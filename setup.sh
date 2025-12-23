#!/bin/bash

# Job Portal Backend Setup Script

echo "🚀 Setting up Job Portal Backend (Node.js + Supabase)"
echo "=================================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

echo "✅ Node.js version: $(node --version)"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed. Please install npm first."
    exit 1
fi

echo "✅ npm version: $(npm --version)"

# Create uploads directory
echo "📁 Creating directories..."
mkdir -p uploads/avatars
echo "✅ Directories created"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -eq 0 ]; then
    echo "✅ Dependencies installed successfully"
else
    echo "❌ Failed to install dependencies"
    exit 1
fi

# Check if .env exists
if [ ! -f ".env" ]; then
    echo "📝 Creating .env file from .env.example..."
    cp .env.example .env
    echo "⚠️  Please edit .env and add your Supabase credentials"
else
    echo "✅ .env file already exists"
fi

# Summary
echo ""
echo "=================================================="
echo "✅ Setup completed successfully!"
echo "=================================================="
echo ""
echo "📋 Next steps:"
echo "1. Edit .env with your Supabase credentials"
echo "2. Create database schema in Supabase:"
echo "   - Go to Supabase Dashboard → SQL Editor"
echo "   - Copy content from db/schema.sql"
echo "   - Execute the SQL"
echo "3. Run development server:"
echo "   npm run dev"
echo "4. Or run production server:"
echo "   npm start"
echo ""
echo "📚 For more information, see README.md"
echo ""
