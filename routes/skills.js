const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Get user skills
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const { data: skills, error } = await supabase
      .from('user_skills')
      .select('skill')
      .eq('user_id', userId);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      data: skills.map(s => s.skill)
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get skills'
    });
  }
});

// Update user skills
router.put('/:userId', authenticateToken, async (req, res) => {
  try {
    if (req.user.id !== parseInt(req.params.userId) && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    const { userId } = req.params;
    const { skills } = req.body;

    if (!Array.isArray(skills)) {
      return res.status(400).json({
        success: false,
        message: 'Skills must be an array'
      });
    }

    // Delete existing skills
    await supabase
      .from('user_skills')
      .delete()
      .eq('user_id', userId);

    // Insert new skills
    if (skills.length > 0) {
      const skillsData = skills.map(skill => ({
        user_id: userId,
        skill,
        added_at: new Date()
      }));

      const { error } = await supabase
        .from('user_skills')
        .insert(skillsData);

      if (error) {
        return res.status(400).json({
          success: false,
          message: error.message
        });
      }
    }

    res.json({
      success: true,
      message: 'Skills updated successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

module.exports = router;
