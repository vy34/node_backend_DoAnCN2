const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Get all candidates (recruiter only)
router.get('/', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'recruiter') {
      return res.status(403).json({
        success: false,
        message: 'Only recruiters can view candidates'
      });
    }

    const { page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    const { data, count, error } = await supabase
      .from('candidates')
      .select('*', { count: 'exact' })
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
      message: 'Failed to get candidates'
    });
  }
});

// Get candidate profile
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !user) {
      return res.status(404).json({
        success: false,
        message: 'Candidate not found'
      });
    }

    // Get candidate details
    const { data: candidate } = await supabase
      .from('candidates')
      .select('*')
      .eq('user_id', userId)
      .single();

    // Get skills
    const { data: skills } = await supabase
      .from('user_skills')
      .select('skill')
      .eq('user_id', userId);

    res.json({
      success: true,
      data: {
        ...user,
        profile: candidate,
        skills: skills?.map(s => s.skill) || []
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get candidate'
    });
  }
});

// Update candidate profile
router.put('/:userId', authenticateToken, async (req, res) => {
  try {
    if (req.user.id !== parseInt(req.params.userId) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { userId } = req.params;
    const { full_name, bio, experience, education, portfolio_url, phone } = req.body;

    // Update user basic info
    await supabase
      .from('users')
      .update({ full_name })
      .eq('id', userId);

    // Update or create candidate profile
    const { data: existing } = await supabase
      .from('candidates')
      .select('id')
      .eq('user_id', userId)
      .single();

    if (existing) {
      await supabase
        .from('candidates')
        .update({
          bio,
          experience,
          education,
          portfolio_url,
          phone,
          updated_at: new Date()
        })
        .eq('user_id', userId);
    } else {
      await supabase
        .from('candidates')
        .insert([
          {
            user_id: userId,
            bio,
            experience,
            education,
            portfolio_url,
            phone,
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
