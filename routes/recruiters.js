const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Get all recruiters
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    const { data, count, error } = await supabase
      .from('recruiters')
      .select('*, users(*)', { count: 'exact' })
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
      .select('*, users(*)')
      .eq('user_id', userId)
      .single();

    if (error || !recruiter) {
      return res.status(404).json({
        success: false,
        message: 'Recruiter not found'
      });
    }

    // Get recruiter jobs count
    const { count: jobsCount } = await supabase
      .from('jobs')
      .select('id', { count: 'exact' })
      .eq('recruiter_id', userId);

    res.json({
      success: true,
      data: {
        ...recruiter,
        jobs_count: jobsCount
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
    const { company_name, company_website, company_logo, bio, phone, address } = req.body;

    // Update user basic info
    await supabase
      .from('users')
      .update({ full_name: company_name })
      .eq('id', userId);

    // Update or create recruiter profile
    const { data: existing } = await supabase
      .from('recruiters')
      .select('id')
      .eq('user_id', userId)
      .single();

    if (existing) {
      await supabase
        .from('recruiters')
        .update({
          company_name,
          company_website,
          company_logo,
          bio,
          phone,
          address,
          updated_at: new Date()
        })
        .eq('user_id', userId);
    } else {
      await supabase
        .from('recruiters')
        .insert([
          {
            user_id: userId,
            company_name,
            company_website,
            company_logo,
            bio,
            phone,
            address,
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
