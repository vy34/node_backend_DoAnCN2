const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken, optionalAuth } = require('../middleware/authenticate');

// Get job list
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { page = 1, limit = 10, search, category, salary_min, salary_max, job_status } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('jobs')
      .select('*', { count: 'exact' });

    if (search) {
      query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
    }

    if (category) {
      query = query.eq('category', category);
    }

    if (salary_min) {
      query = query.gte('salary_min', salary_min);
    }

    if (salary_max) {
      query = query.lte('salary_max', salary_max);
    }

    if (job_status) {
      query = query.eq('job_status', job_status);
    } else {
      query = query.eq('job_status', 'active');
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      data,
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

    const { data: job, error } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Get application count
    const { data: applications } = await supabase
      .from('applications')
      .select('id', { count: 'exact' })
      .eq('job_id', id);

    res.json({
      success: true,
      data: {
        ...job,
        total_applicants: applications?.length || 0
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

    const { title, description, category, salary_min, salary_max, location, requirements } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    const { data: newJob, error } = await supabase
      .from('jobs')
      .insert([
        {
          title,
          description,
          category,
          salary_min,
          salary_max,
          location,
          requirements,
          recruiter_id: req.user.id,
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

    const { title, description, category, salary_min, salary_max, location, requirements, job_status } = req.body;

    const { data: updatedJob, error } = await supabase
      .from('jobs')
      .update({
        title,
        description,
        category,
        salary_min,
        salary_max,
        location,
        requirements,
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
    const { job_status = '' } = req.query;

    let query = supabase
      .from('jobs')
      .select('*')
      .eq('recruiter_id', recruiterId);

    if (job_status) {
      query = query.eq('job_status', job_status);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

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
      message: 'Failed to get recruiter jobs'
    });
  }
});

// Get saved jobs
router.get('/saved/list', authenticateToken, async (req, res) => {
  try {
    const { data: savedJobs, error } = await supabase
      .from('saved_jobs')
      .select('jobs(*)')
      .eq('user_id', req.user.id);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      data: savedJobs.map(item => item.jobs)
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
