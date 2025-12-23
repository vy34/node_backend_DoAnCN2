const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Apply for a job
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { job_id, introduction, resume_url } = req.body;

    if (!job_id) {
      return res.status(400).json({
        success: false,
        message: 'Job ID required'
      });
    }

    // Check if already applied
    const { data: existing } = await supabase
      .from('applications')
      .select('id')
      .eq('candidate_id', req.user.id)
      .eq('job_id', job_id)
      .single();

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Already applied for this job'
      });
    }

    const { data: newApp, error } = await supabase
      .from('applications')
      .insert([
        {
          job_id,
          candidate_id: req.user.id,
          introduction: introduction || '',
          resume_url: resume_url || '',
          status: 'pending',
          applied_at: new Date()
        }
      ])
      .select();

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully',
      data: newApp[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Application failed'
    });
  }
});

// Helper function to format application
const formatApplication = (app, jobData = null, recruiterData = null, candidateData = null) => {
  const job = jobData || app.jobs;
  const recruiter = recruiterData || app.jobs?.recruiters;
  const candidate = candidateData || app.candidates;
  const user = app.users || candidate?.users;

  return {
    id: app.id,
    job_id: app.job_id,
    candidate_id: app.candidate_id,
    status: app.status || 'pending',
    introduction: app.introduction || '',
    resume_url: app.resume_url || '',
    applied_at: app.applied_at,
    viewed_at: app.viewed_at,
    accepted_at: app.accepted_at,
    rejected_at: app.rejected_at,
    // Job info
    job_title: job?.title || '',
    company_name: recruiter?.company_name || job?.recruiters?.company_name || '',
    logo_url: recruiter?.logo_url || job?.recruiters?.logo_url || '',
    work_location: job?.work_location || '',
    salary: job?.salary || '',
    job_type: job?.job_type || '',
    workplace_type: job?.workplace_type || '',
    // Recruiter info
    recruiter_id: job?.recruiter_id || '',
    // Candidate info
    candidate_name: user?.full_name || candidate?.users?.full_name || '',
    candidate_email: user?.email || candidate?.users?.email || '',
    candidate_avatar: user?.avatar_url || candidate?.users?.avatar_url || '',
    candidate_phone: candidate?.phone || ''
  };
};

// Get candidate applications
router.get('/candidate/list', authenticateToken, async (req, res) => {
  try {
    const { status = '' } = req.query;

    let query = supabase
      .from('applications')
      .select('*, jobs(*, recruiters(company_name, logo_url))')
      .eq('candidate_id', req.user.id);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: applications, error } = await query.order('applied_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedApplications = applications.map(app => formatApplication(app));

    res.json({
      success: true,
      data: formattedApplications
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get applications'
    });
  }
});

// Get job applications (recruiter)
router.get('/job/:jobId', authenticateToken, async (req, res) => {
  try {
    const { jobId } = req.params;
    const { status = '' } = req.query;

    // Verify job ownership
    const { data: job } = await supabase
      .from('jobs')
      .select('*, recruiters(company_name, logo_url)')
      .eq('id', jobId)
      .single();

    if (!job || job.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    let query = supabase
      .from('applications')
      .select('*, candidates(*, users(full_name, email, avatar_url))')
      .eq('job_id', jobId);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: applications, error } = await query.order('applied_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedApplications = applications.map(app => 
      formatApplication(app, job, job.recruiters, app.candidates)
    );

    res.json({
      success: true,
      data: formattedApplications
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get job applications'
    });
  }
});

// Get all recruiter applications
router.get('/recruiter/list', authenticateToken, async (req, res) => {
  try {
    const { status = '' } = req.query;

    // Get all recruiter jobs
    const { data: jobs } = await supabase
      .from('jobs')
      .select('id')
      .eq('recruiter_id', req.user.id);

    if (!jobs || jobs.length === 0) {
      return res.json({
        success: true,
        data: []
      });
    }

    const jobIds = jobs.map(j => j.id);

    let query = supabase
      .from('applications')
      .select('*, jobs(*, recruiters(company_name, logo_url)), candidates(*, users(full_name, email, avatar_url))')
      .in('job_id', jobIds);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: applications, error } = await query.order('applied_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedApplications = applications.map(app => formatApplication(app));

    res.json({
      success: true,
      data: formattedApplications
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get applications'
    });
  }
});

// Get application detail
router.get('/:applicationId', authenticateToken, async (req, res) => {
  try {
    const { applicationId } = req.params;

    const { data: app, error } = await supabase
      .from('applications')
      .select('*, jobs(*, recruiters(company_name, logo_url)), candidates(*, users(full_name, email, avatar_url))')
      .eq('id', applicationId)
      .single();

    if (error || !app) {
      return res.status(404).json({
        success: false,
        message: 'Application not found'
      });
    }

    // Verify authorization (candidate or job owner)
    if (app.candidate_id !== req.user.id && app.jobs?.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    res.json({
      success: true,
      data: formatApplication(app)
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get application'
    });
  }
});

// Update application status
router.put('/:applicationId/status', authenticateToken, async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status required'
      });
    }

    // Verify authorization
    const { data: app } = await supabase
      .from('applications')
      .select('*, jobs(recruiter_id)')
      .eq('id', applicationId)
      .single();

    if (!app || app.jobs.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    // Update with timestamp based on status
    const updateData = { status };
    if (status === 'viewed' && !app.viewed_at) {
      updateData.viewed_at = new Date();
    } else if (status === 'accepted') {
      updateData.accepted_at = new Date();
    } else if (status === 'rejected') {
      updateData.rejected_at = new Date();
    }

    const { data: updatedApp, error } = await supabase
      .from('applications')
      .update(updateData)
      .eq('id', applicationId)
      .select();

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Status updated',
      data: updatedApp[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

// Delete/withdraw application
router.delete('/:applicationId', authenticateToken, async (req, res) => {
  try {
    const { applicationId } = req.params;

    // Verify ownership
    const { data: app } = await supabase
      .from('applications')
      .select('candidate_id')
      .eq('id', applicationId)
      .single();

    if (!app || app.candidate_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { error } = await supabase
      .from('applications')
      .delete()
      .eq('id', applicationId);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Application withdrawn successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to withdraw application'
    });
  }
});

module.exports = router;
