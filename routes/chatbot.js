const express = require('express');
const router = express.Router();
const axios = require('axios');

// Test chatbot
router.post('/test', async (req, res) => {
  try {
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'Message required'
      });
    }

    // Call OpenAI API
    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful career advisor chatbot. Help users with job search, career development, and skill recommendations.'
          },
          {
            role: 'user',
            content: message
          }
        ],
        max_tokens: 500,
        temperature: 0.7
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const reply = response.data.choices[0].message.content;

    res.json({
      success: true,
      data: {
        user_message: message,
        bot_reply: reply
      }
    });
  } catch (error) {
    console.error('Chatbot error:', error);
    res.status(500).json({
      success: false,
      message: 'Chatbot request failed'
    });
  }
});

// Career AI endpoint
router.post('/career-advice', async (req, res) => {
  try {
    const { question, user_skills } = req.body;

    if (!question) {
      return res.status(400).json({
        success: false,
        message: 'Question required'
      });
    }

    const skillsText = user_skills ? `User skills: ${user_skills.join(', ')}. ` : '';

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: 'You are an expert career advisor. Provide actionable career development advice based on user skills and goals.'
          },
          {
            role: 'user',
            content: `${skillsText}${question}`
          }
        ],
        max_tokens: 800,
        temperature: 0.7
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const advice = response.data.choices[0].message.content;

    res.json({
      success: true,
      data: {
        question,
        advice
      }
    });
  } catch (error) {
    console.error('Career advice error:', error);
    res.status(500).json({
      success: false,
      message: 'Career advice request failed'
    });
  }
});

module.exports = router;
