const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Apply for a job
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { job_id, cover_letter } = req.body;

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
      .eq('user_id', req.user.id)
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
          user_id: req.user.id,
          cover_letter: cover_letter || '',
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

// Get candidate applications
router.get('/candidate/list', authenticateToken, async (req, res) => {
  try {
    const { status = '' } = req.query;

    let query = supabase
      .from('applications')
      .select('*, jobs(*)')
      .eq('user_id', req.user.id);

    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query.order('applied_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      data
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

    // Verify job ownership
    const { data: job } = await supabase
      .from('jobs')
      .select('recruiter_id')
      .eq('id', jobId)
      .single();

    if (!job || job.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { data, error } = await supabase
      .from('applications')
      .select('*, users(*)')
      .eq('job_id', jobId)
      .order('applied_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get job applications'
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
      .select('jobs(recruiter_id)')
      .eq('id', applicationId)
      .single();

    if (!app || app.jobs.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { data: updatedApp, error } = await supabase
      .from('applications')
      .update({ status })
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

module.exports = router;
