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

    const { data: candidates, count, error } = await supabase
      .from('candidates')
      .select('*, users!inner(email, full_name, avatar_url)', { count: 'exact' })
      .range(offset, offset + limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    // Format response to match frontend model
    const formattedCandidates = await Promise.all(candidates.map(async (candidate) => {
      // Get application count
      const { count: totalApplication } = await supabase
        .from('applications')
        .select('id', { count: 'exact' })
        .eq('candidate_id', candidate.user_id);

      return {
        user_id: candidate.user_id,
        email: candidate.users?.email || '',
        full_name: candidate.users?.full_name || '',
        avatar_url: candidate.users?.avatar_url || '',
        phone: candidate.phone || '',
        location: candidate.location || '',
        job_title: candidate.job_title || '',
        summary: candidate.summary || '',
        experience: candidate.experience || '',
        education: candidate.education || '',
        portfolio_url: candidate.portfolio_url || '',
        total_application: totalApplication || 0,
        created_at: candidate.created_at
      };
    }));

    res.json({
      success: true,
      data: formattedCandidates,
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

    // Get application count
    const { count: totalApplication } = await supabase
      .from('applications')
      .select('id', { count: 'exact' })
      .eq('candidate_id', userId);

    res.json({
      success: true,
      data: {
        user_id: user.id,
        email: user.email || '',
        full_name: user.full_name || '',
        avatar_url: user.avatar_url || '',
        phone: candidate?.phone || '',
        location: candidate?.location || '',
        job_title: candidate?.job_title || '',
        summary: candidate?.summary || '',
        experience: candidate?.experience || '',
        education: candidate?.education || '',
        portfolio_url: candidate?.portfolio_url || '',
        total_application: totalApplication || 0,
        skills: skills?.map(s => s.skill) || [],
        created_at: candidate?.created_at || user.created_at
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
    const { full_name, avatar_url, phone, location, job_title, summary, experience, education, portfolio_url } = req.body;

    // Update user basic info
    const userUpdate = {};
    if (full_name !== undefined) userUpdate.full_name = full_name;
    if (avatar_url !== undefined) userUpdate.avatar_url = avatar_url;
    
    if (Object.keys(userUpdate).length > 0) {
      await supabase
        .from('users')
        .update(userUpdate)
        .eq('id', userId);
    }

    // Update or create candidate profile
    const { data: existing } = await supabase
      .from('candidates')
      .select('id')
      .eq('user_id', userId)
      .single();

    const candidateData = {
      phone,
      location,
      job_title,
      summary,
      experience,
      education,
      portfolio_url,
      updated_at: new Date()
    };

    if (existing) {
      await supabase
        .from('candidates')
        .update(candidateData)
        .eq('user_id', userId);
    } else {
      await supabase
        .from('candidates')
        .insert([
          {
            user_id: userId,
            ...candidateData,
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
