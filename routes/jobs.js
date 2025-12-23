const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken, optionalAuth } = require('../middleware/authenticate');

// Get job list
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { page = 1, limit = 10, search, field_id, job_status, user_id } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('jobs')
      .select('*, recruiters!inner(company_name, logo_url)', { count: 'exact' });

    if (search) {
      query = query.or(`title.ilike.%${search}%,job_description.ilike.%${search}%`);
    }

    if (field_id) {
      query = query.eq('field_id', field_id);
    }

    if (job_status) {
      query = query.eq('job_status', job_status);
    } else {
      query = query.eq('job_status', 'active');
    }

    const { data: jobs, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    // Get saved jobs for user if authenticated
    let savedJobIds = [];
    const userId = req.user?.id || user_id;
    if (userId) {
      const { data: savedJobs } = await supabase
        .from('saved_jobs')
        .select('job_id')
        .eq('user_id', userId);
      savedJobIds = savedJobs?.map(s => s.job_id) || [];
    }

    // Format response to match frontend model
    const formattedJobs = jobs.map(job => ({
      id: job.id,
      recruiter_id: job.recruiter_id,
      title: job.title,
      salary: job.salary,
      job_type: job.job_type || '',
      workplace_type: job.workplace_type || '',
      experience: job.experience,
      vacancy_count: job.vacancy_count || 1,
      field_id: job.field_id,
      job_description: job.job_description,
      requirements: job.requirements,
      interest: job.interest,
      work_location: job.work_location,
      working_time: job.working_time,
      deadline: job.deadline,
      job_status: job.job_status,
      created_at: job.created_at,
      company_name: job.recruiters?.company_name || '',
      logo_url: job.recruiters?.logo_url || '',
      isSaved: savedJobIds.includes(job.id) ? 1 : 0,
      avg_rating: 0,
      total_applicants: 0,
      interviewing_count: 0
    }));

    res.json({
      success: true,
      data: formattedJobs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get jobs'
    });
  }
});

// Get job detail
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.query.user_id;

    const { data: job, error } = await supabase
      .from('jobs')
      .select('*, recruiters(company_name, logo_url)')
      .eq('id', id)
      .single();

    if (error) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Get application count
    const { count: totalApplicants } = await supabase
      .from('applications')
      .select('id', { count: 'exact' })
      .eq('job_id', id);

    // Get interviewing count
    const { count: interviewingCount } = await supabase
      .from('applications')
      .select('id', { count: 'exact' })
      .eq('job_id', id)
      .eq('status', 'interviewing');

    // Get average rating
    const { data: reviews } = await supabase
      .from('reviews')
      .select('rating')
      .eq('job_id', id)
      .eq('status', 'sent');
    
    const avgRating = reviews?.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

    // Check if saved
    let isSaved = 0;
    if (userId) {
      const { data: saved } = await supabase
        .from('saved_jobs')
        .select('id')
        .eq('user_id', userId)
        .eq('job_id', id)
        .single();
      isSaved = saved ? 1 : 0;
    }

    res.json({
      success: true,
      data: {
        id: job.id,
        recruiter_id: job.recruiter_id,
        title: job.title,
        salary: job.salary,
        job_type: job.job_type || '',
        workplace_type: job.workplace_type || '',
        experience: job.experience,
        vacancy_count: job.vacancy_count || 1,
        field_id: job.field_id,
        job_description: job.job_description,
        requirements: job.requirements,
        interest: job.interest,
        work_location: job.work_location,
        working_time: job.working_time,
        deadline: job.deadline,
        job_status: job.job_status,
        created_at: job.created_at,
        company_name: job.recruiters?.company_name || '',
        logo_url: job.recruiters?.logo_url || '',
        isSaved: isSaved,
        avg_rating: avgRating,
        total_applicants: totalApplicants || 0,
        interviewing_count: interviewingCount || 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get job'
    });
  }
});

// Create job
router.post('/', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'recruiter') {
      return res.status(403).json({
        success: false,
        message: 'Only recruiters can create jobs'
      });
    }

    const { 
      title, salary, job_type, workplace_type, experience, vacancy_count,
      field_id, job_description, requirements, interest, work_location,
      working_time, deadline
    } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    const { data: newJob, error } = await supabase
      .from('jobs')
      .insert([
        {
          recruiter_id: req.user.id,
          title,
          salary,
          job_type,
          workplace_type,
          experience,
          vacancy_count: vacancy_count || 1,
          field_id,
          job_description,
          requirements,
          interest,
          work_location,
          working_time,
          deadline,
          job_status: 'active',
          created_at: new Date(),
          updated_at: new Date()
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
      message: 'Job created successfully',
      data: newJob[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to create job'
    });
  }
});

// Update job
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check ownership
    const { data: job } = await supabase
      .from('jobs')
      .select('recruiter_id')
      .eq('id', id)
      .single();

    if (!job || job.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { 
      title, salary, job_type, workplace_type, experience, vacancy_count,
      field_id, job_description, requirements, interest, work_location,
      working_time, deadline, job_status
    } = req.body;

    const { data: updatedJob, error } = await supabase
      .from('jobs')
      .update({
        title,
        salary,
        job_type,
        workplace_type,
        experience,
        vacancy_count,
        field_id,
        job_description,
        requirements,
        interest,
        work_location,
        working_time,
        deadline,
        job_status,
        updated_at: new Date()
      })
      .eq('id', id)
      .select();

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Job updated successfully',
      data: updatedJob[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to update job'
    });
  }
});

// Delete job
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check ownership
    const { data: job } = await supabase
      .from('jobs')
      .select('recruiter_id')
      .eq('id', id)
      .single();

    if (!job || job.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { error } = await supabase
      .from('jobs')
      .delete()
      .eq('id', id);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Job deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to delete job'
    });
  }
});

// Get recruiter jobs
router.get('/recruiter/:recruiterId', async (req, res) => {
  try {
    const { recruiterId } = req.params;
    const { job_status = '', user_id } = req.query;

    let query = supabase
      .from('jobs')
      .select('*, recruiters(company_name, logo_url)')
      .eq('recruiter_id', recruiterId);

    if (job_status) {
      query = query.eq('job_status', job_status);
    }

    const { data: jobs, error } = await query.order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    // Get saved jobs for user
    let savedJobIds = [];
    if (user_id) {
      const { data: savedJobs } = await supabase
        .from('saved_jobs')
        .select('job_id')
        .eq('user_id', user_id);
      savedJobIds = savedJobs?.map(s => s.job_id) || [];
    }

    // Format response
    const formattedJobs = jobs.map(job => ({
      id: job.id,
      recruiter_id: job.recruiter_id,
      title: job.title,
      salary: job.salary,
      job_type: job.job_type || '',
      workplace_type: job.workplace_type || '',
      experience: job.experience,
      vacancy_count: job.vacancy_count || 1,
      field_id: job.field_id,
      job_description: job.job_description,
      requirements: job.requirements,
      interest: job.interest,
      work_location: job.work_location,
      working_time: job.working_time,
      deadline: job.deadline,
      job_status: job.job_status,
      created_at: job.created_at,
      company_name: job.recruiters?.company_name || '',
      logo_url: job.recruiters?.logo_url || '',
      isSaved: savedJobIds.includes(job.id) ? 1 : 0,
      avg_rating: 0,
      total_applicants: 0,
      interviewing_count: 0
    }));

    res.json({
      success: true,
      data: formattedJobs
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get recruiter jobs'
    });
  }
});

// Get saved jobs
router.get('/saved/list', authenticateToken, async (req, res) => {
  try {
    const { data: savedJobs, error } = await supabase
      .from('saved_jobs')
      .select('job_id, jobs(*, recruiters(company_name, logo_url))')
      .eq('user_id', req.user.id);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedJobs = savedJobs.map(item => {
      const job = item.jobs;
      return {
        id: job.id,
        recruiter_id: job.recruiter_id,
        title: job.title,
        salary: job.salary,
        job_type: job.job_type || '',
        workplace_type: job.workplace_type || '',
        experience: job.experience,
        vacancy_count: job.vacancy_count || 1,
        field_id: job.field_id,
        job_description: job.job_description,
        requirements: job.requirements,
        interest: job.interest,
        work_location: job.work_location,
        working_time: job.working_time,
        deadline: job.deadline,
        job_status: job.job_status,
        created_at: job.created_at,
        company_name: job.recruiters?.company_name || '',
        logo_url: job.recruiters?.logo_url || '',
        isSaved: 1,
        avg_rating: 0,
        total_applicants: 0,
        interviewing_count: 0
      };
    });

    res.json({
      success: true,
      data: formattedJobs
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get saved jobs'
    });
  }
});

// Toggle save job
router.post('/save/:jobId', authenticateToken, async (req, res) => {
  try {
    const { jobId } = req.params;

    const { data: existing } = await supabase
      .from('saved_jobs')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('job_id', jobId)
      .single();

    if (existing) {
      await supabase
        .from('saved_jobs')
        .delete()
        .eq('id', existing.id);

      return res.json({
        success: true,
        message: 'Job unsaved'
      });
    }

    const { error } = await supabase
      .from('saved_jobs')
      .insert([
        {
          user_id: req.user.id,
          job_id: jobId,
          saved_at: new Date()
        }
      ]);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Job saved successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to save job'
    });
  }
});

module.exports = router;
