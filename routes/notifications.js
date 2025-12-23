const express = require('express');
const router = express.Router();
const { supabase } = require('../db/supabaseClient');
const { authenticateToken } = require('../middleware/authenticate');

// Get user notifications
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { read = null, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', req.user.id);

    if (read !== null) {
      query = query.eq('is_read', read === 'true' ? 1 : 0);
    }

    const { data: notifications, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    // Format response to match frontend model
    const formattedNotifications = notifications.map(notif => ({
      id: notif.id,
      user_id: notif.user_id,
      title: notif.title || '',
      message: typeof notif.message === 'string' ? JSON.parse(notif.message || '{}') : (notif.message || {}),
      type: notif.type || 'info',
      is_read: notif.is_read || 0,
      created_at: notif.created_at
    }));

    res.json({
      success: true,
      data: formattedNotifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get notifications'
    });
  }
});

// Mark notification as read
router.put('/:notificationId/read', authenticateToken, async (req, res) => {
  try {
    const { notificationId } = req.params;

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: 1 })
      .eq('id', notificationId)
      .eq('user_id', req.user.id);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

// Mark all notifications as read
router.put('/all/read', authenticateToken, async (req, res) => {
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: 1 })
      .eq('user_id', req.user.id)
      .eq('is_read', 0);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'All notifications marked as read'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Update failed'
    });
  }
});

// Add notification
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { user_id, title, message, type } = req.body;

    if (!user_id || !title) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // message can be an object or string
    const messageData = typeof message === 'object' ? JSON.stringify(message) : message;

    const { data: newNotif, error } = await supabase
      .from('notifications')
      .insert([
        {
          user_id,
          title,
          message: messageData,
          type: type || 'info',
          is_read: 0,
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

    const notif = newNotif[0];
    res.status(201).json({
      success: true,
      message: 'Notification created',
      data: {
        id: notif.id,
        user_id: notif.user_id,
        title: notif.title,
        message: typeof notif.message === 'string' ? JSON.parse(notif.message || '{}') : (notif.message || {}),
        type: notif.type,
        is_read: notif.is_read,
        created_at: notif.created_at
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to create notification'
    });
  }
});

// Delete notification
router.delete('/:notificationId', authenticateToken, async (req, res) => {
  try {
    const { notificationId } = req.params;

    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', req.user.id);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      message: 'Notification deleted'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Delete failed'
    });
  }
});

// Get unread count
router.get('/unread/count', authenticateToken, async (req, res) => {
  try {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact' })
      .eq('user_id', req.user.id)
      .eq('is_read', 0);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.json({
      success: true,
      data: { count: count || 0 }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to get count'
    });
  }
});

module.exports = router;
