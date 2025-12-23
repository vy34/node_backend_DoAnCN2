const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Get all recruiters
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    const { data: recruiters, count, error } = await supabase
      .from('recruiters')
      .select('*, users!inner(email, avatar_url)', { count: 'exact' })
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    // Format response to match frontend model
    const formattedRecruiters = await Promise.all(recruiters.map(async (recruiter) => {
      // Get job count
      const { count: totalJob } = await supabase
        .from('jobs')
        .select('id', { count: 'exact' })
        .eq('recruiter_id', recruiter.user_id);

      // Get average rating
      const { data: reviews } = await supabase
        .from('reviews')
        .select('rating')
        .eq('recruiter_id', recruiter.user_id)
        .eq('status', 'sent');
      
      const avgRating = reviews?.length > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
        : 0;

      return {
        user_id: recruiter.user_id,
        email: recruiter.users?.email || '',
        avatar_url: recruiter.users?.avatar_url || '',
        company_name: recruiter.company_name || '',
        description: recruiter.description || '',
        location: recruiter.location || '',
        phone: recruiter.phone || '',
        website: recruiter.website || '',
        logo_url: recruiter.logo_url || '',
        size: recruiter.size || '',
        industry: recruiter.industry || '',
        total_job: totalJob || 0,
        avg_rating: avgRating,
        created_at: recruiter.created_at
      };
    }));

    res.json({
      success: true,
      data: formattedRecruiters,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get recruiters'
    });
  }
});

// Get recruiter profile
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const { data: recruiter, error } = await supabase
      .from('recruiters')
      .select('*, users!inner(email, avatar_url)')
      .eq('user_id', userId)
      .single();

    if (error || !recruiter) {
      return res.status(404).json({
        success: false,
        message: 'Recruiter not found'
      });
    }

    // Get recruiter jobs count
    const { count: totalJob } = await supabase
      .from('jobs')
      .select('id', { count: 'exact' })
      .eq('recruiter_id', userId);

    // Get average rating
    const { data: reviews } = await supabase
      .from('reviews')
      .select('rating')
      .eq('recruiter_id', userId)
      .eq('status', 'sent');
    
    const avgRating = reviews?.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

    res.json({
      success: true,
      data: {
        user_id: recruiter.user_id,
        email: recruiter.users?.email || '',
        avatar_url: recruiter.users?.avatar_url || '',
        company_name: recruiter.company_name || '',
        description: recruiter.description || '',
        location: recruiter.location || '',
        phone: recruiter.phone || '',
        website: recruiter.website || '',
        logo_url: recruiter.logo_url || '',
        size: recruiter.size || '',
        industry: recruiter.industry || '',
        total_job: totalJob || 0,
        avg_rating: avgRating,
        created_at: recruiter.created_at
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get recruiter'
    });
  }
});

// Update recruiter profile
router.put('/:userId', authenticateToken, async (req, res) => {
  try {
    if (req.user.id !== parseInt(req.params.userId) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { userId } = req.params;
    const { company_name, description, location, phone, website, logo_url, size, industry, avatar_url } = req.body;

    // Update user basic info
    const userUpdate = {};
    if (avatar_url !== undefined) userUpdate.avatar_url = avatar_url;
    if (company_name !== undefined) userUpdate.full_name = company_name;
    
    if (Object.keys(userUpdate).length > 0) {
      await supabase
        .from('users')
        .update(userUpdate)
        .eq('id', userId);
    }

    // Update or create recruiter profile
    const { data: existing } = await supabase
      .from('recruiters')
      .select('id')
      .eq('user_id', userId)
      .single();

    const recruiterData = {
      company_name,
      description,
      location,
      phone,
      website,
      logo_url,
      size,
      industry,
      updated_at: new Date()
    };

    if (existing) {
      await supabase
        .from('recruiters')
        .update(recruiterData)
        .eq('user_id', userId);
    } else {
      await supabase
        .from('recruiters')
        .insert([
          {
            user_id: userId,
            ...recruiterData,
            created_at: new Date()
          }
        ]);
    }

    res.json({
      success: true,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

module.exports = router;
