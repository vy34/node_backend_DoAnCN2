const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Helper function to format review
const formatReview = (review) => {
  const user = review.users;
  const job = review.jobs;
  const recruiter = job?.recruiters;

  return {
    id: review.id,
    job_id: review.job_id,
    recruiter_id: review.recruiter_id,
    user_id: review.user_id,
    rating: parseInt(review.rating) || 0,
    content: review.content || '',
    status: review.status || 'pending',
    created_at: review.created_at,
    // User info
    user_name: user?.full_name || '',
    user_avatar: user?.avatar_url || '',
    // Job info
    job_title: job?.title || '',
    // Recruiter info
    company_name: recruiter?.company_name || ''
  };
};

// Get reviews for a job
router.get('/job/:jobId', async (req, res) => {
  try {
    const { jobId } = req.params;
    const { page = 1, limit = 10, status = 'sent' } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('reviews')
      .select('*, users(full_name, avatar_url), jobs(title, recruiter_id, recruiters(company_name))', { count: 'exact' })
      .eq('job_id', jobId);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: reviews, count, error } = await query
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedReviews = reviews.map(review => formatReview(review));

    res.json({
      success: true,
      data: formattedReviews,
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

// Get reviews for a recruiter
router.get('/recruiter/:recruiterId', async (req, res) => {
  try {
    const { recruiterId } = req.params;
    const { page = 1, limit = 10, status = 'sent' } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('reviews')
      .select('*, users(full_name, avatar_url), jobs(title, recruiter_id, recruiters(company_name))', { count: 'exact' })
      .eq('recruiter_id', recruiterId);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: reviews, count, error } = await query
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedReviews = reviews.map(review => formatReview(review));

    res.json({
      success: true,
      data: formattedReviews,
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

// Get user's reviews
router.get('/user/list', authenticateToken, async (req, res) => {
  try {
    const { status = '' } = req.query;

    let query = supabase
      .from('reviews')
      .select('*, users(full_name, avatar_url), jobs(title, recruiter_id, recruiters(company_name))')
      .eq('user_id', req.user.id);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: reviews, error } = await query.order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    const formattedReviews = reviews.map(review => formatReview(review));

    res.json({
      success: true,
      data: formattedReviews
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
    const { job_id, recruiter_id, rating, content } = req.body;

    if (!job_id || !rating) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // Get recruiter_id from job if not provided
    let finalRecruiterId = recruiter_id;
    if (!finalRecruiterId) {
      const { data: job } = await supabase
        .from('jobs')
        .select('recruiter_id')
        .eq('id', job_id)
        .single();
      finalRecruiterId = job?.recruiter_id;
    }

    // Check if user applied for this job
    const { data: application } = await supabase
      .from('applications')
      .select('id')
      .eq('candidate_id', req.user.id)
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
          recruiter_id: finalRecruiterId,
          user_id: req.user.id,
          rating: parseInt(rating),
          content: content || '',
          status: 'pending',
          created_at: new Date()
        }
      ])
      .select('*, users(full_name, avatar_url), jobs(title, recruiter_id, recruiters(company_name))');

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(201).json({
      success: true,
      message: 'Review submitted',
      data: formatReview(newReview[0])
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to post review'
    });
  }
});

// Update review
router.put('/:reviewId', authenticateToken, async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { rating, content } = req.body;

    // Verify ownership
    const { data: review } = await supabase
      .from('reviews')
      .select('user_id')
      .eq('id', reviewId)
      .single();

    if (!review || review.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const updateData = {};
    if (rating !== undefined) updateData.rating = parseInt(rating);
    if (content !== undefined) updateData.content = content;
    updateData.status = 'pending'; // Reset status when updated

    const { data: updatedReview, error } = await supabase
      .from('reviews')
      .update(updateData)
      .eq('id', reviewId)
      .select('*, users(full_name, avatar_url), jobs(title, recruiter_id, recruiters(company_name))');

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Review updated',
      data: formatReview(updatedReview[0])
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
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
      .select('recruiter_id')
      .eq('id', reviewId)
      .single();

    if (!review || review.recruiter_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { data: updatedReview, error } = await supabase
      .from('reviews')
      .update({ status })
      .eq('id', reviewId)
      .select('*, users(full_name, avatar_url), jobs(title, recruiter_id, recruiters(company_name))');

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Review status updated',
      data: formatReview(updatedReview[0])
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

// Delete review
router.delete('/:reviewId', authenticateToken, async (req, res) => {
  try {
    const { reviewId } = req.params;

    // Verify ownership
    const { data: review } = await supabase
      .from('reviews')
      .select('user_id')
      .eq('id', reviewId)
      .single();

    if (!review || review.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { error } = await supabase
      .from('reviews')
      .delete()
      .eq('id', reviewId);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Review deleted'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Delete failed'
    });
  }
});

module.exports = router;
