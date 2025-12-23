// Test file for verifying API setup
// Run with: node test.js

const http = require('http');

const API_URL = 'http://localhost:3000';

const tests = [
  {
    name: 'Health Check',
    method: 'GET',
    path: '/',
    body: null
  },
  {
    name: 'Get Jobs',
    method: 'GET',
    path: '/api/jobs',
    body: null
  },
  {
    name: 'Register User',
    method: 'POST',
    path: '/api/auth/register',
    body: {
      email: 'test@example.com',
      password: 'password123',
      full_name: 'Test User',
      role: 'candidate'
    }
  },
  {
    name: 'Login User',
    method: 'POST',
    path: '/api/auth/login',
    body: {
      email: 'test@example.com',
      password: 'password123'
    }
  }
];

async function runTests() {
  console.log('🧪 Running API Tests...\n');
  
  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      const result = await makeRequest(test);
      
      if (result.status >= 200 && result.status < 500) {
        console.log(`✅ ${test.name}`);
        console.log(`   Status: ${result.status}`);
        console.log(`   Response: ${JSON.stringify(result.data).substring(0, 100)}...\n`);
        passed++;
      } else {
        console.log(`❌ ${test.name}`);
        console.log(`   Status: ${result.status}\n`);
        failed++;
      }
    } catch (error) {
      console.log(`❌ ${test.name}`);
      console.log(`   Error: ${error.message}\n`);
      failed++;
    }
  }

  console.log(`\n📊 Test Results:`);
  console.log(`   ✅ Passed: ${passed}`);
  console.log(`   ❌ Failed: ${failed}`);
  console.log(`   Total: ${tests.length}\n`);

  if (failed === 0) {
    console.log('🎉 All tests passed!');
  } else {
    console.log('⚠️  Some tests failed. Check your setup.');
  }
}

function makeRequest(test) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_URL + test.path);
    
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: test.method,
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const parsedData = JSON.parse(data);
          resolve({
            status: res.statusCode,
            data: parsedData
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            data: data
          });
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (test.body) {
      req.write(JSON.stringify(test.body));
    }

    req.end();
  });
}

// Run tests
runTests().catch(console.error);
