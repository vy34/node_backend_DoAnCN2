const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Get reviews for a job
router.get('/job/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const { page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    const { data, count, error } = await supabase
      .from('reviews')
      .select('*, users(*)', { count: 'exact' })
      .eq('job_id', jobId)
      .eq('status', 'sent')
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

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
      message: 'Failed to get reviews'
    });
  }
});

// Post review
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { job_id, rating, comment } = req.body;

    if (!job_id || !rating) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // Check if user applied for this job
    const { data: application } = await supabase
      .from('applications')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('job_id', job_id)
      .single();

    if (!application) {
      return res.status(403).json({
        success: false,
        message: 'You can only review jobs you applied for'
      });
    }

    // Check if already reviewed
    const { data: existingReview } = await supabase
      .from('reviews')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('job_id', job_id)
      .single();

    if (existingReview) {
      return res.status(400).json({
        success: false,
        message: 'You already reviewed this job'
      });
    }

    const { data: newReview, error } = await supabase
      .from('reviews')
      .insert([
        {
          job_id,
          user_id: req.user.id,
          rating,
          comment: comment || '',
          status: 'pending',
          created_at: new Date()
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
      message: 'Review submitted',
      data: newReview[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to post review'
    });
  }
});

// Update review status (recruiter only)
router.put('/:reviewId/status', authenticateToken, async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { status } = req.body;

    // Verify authorization
    const { data: review } = await supabase
      .from('reviews')
      .select('jobs(recruiter_id)')
      .eq('id', reviewId)
      .single();

    if (!review || review.jobs.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { data: updatedReview, error } = await supabase
      .from('reviews')
      .update({ status })
      .eq('id', reviewId)
      .select();

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Review status updated',
      data: updatedReview[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

module.exports = router;
