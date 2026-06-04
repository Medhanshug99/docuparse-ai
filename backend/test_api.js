const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');
const path = require('path');
const { Client } = require('pg');

const BASE_URL = 'http://localhost:4000/api';

async function testApi() {
  try {
    console.log('1. Registering user...');
    const email = `test${Date.now()}@example.com`;
    const password = 'password123';
    
    
    
    let registerRes;
    try {
      registerRes = await axios.post(`${BASE_URL}/auth/register`, {
        email,
        password,
        name: 'Test User'
      });
      console.log('Registered successfully:', registerRes.data);
    } catch (e) {
      console.log('Register failed, trying to login with existing user if any.', e.response?.data || e.message);
    }

    console.log('1.5. Verifying user in DB...');
    const client = new Client({
      host: '127.0.0.1',
      port: 5433,
      user: 'postgres',
      password: 'password',
      database: 'docuparse'
    });
    await client.connect();
    await client.query('UPDATE users SET is_verified = true WHERE email = $1', [email]);
    await client.end();

    console.log('2. Logging in...');
    const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
      email,
      password
    });
    const token = loginRes.data.data.token;
    console.log('Logged in successfully, token received.');

    console.log('3. Downloading a sample invoice...');
    const sampleUrl = 'https://templates.invoicehome.com/invoice-template-us-neat-750px.png';
    const imagePath = path.join(__dirname, 'sample_invoice.png');
    const imageRes = await axios({
      url: sampleUrl,
      method: 'GET',
      responseType: 'stream'
    });
    const writer = fs.createWriteStream(imagePath);
    imageRes.data.pipe(writer);
    
    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
    });
    console.log('Sample invoice downloaded.');

    console.log('4. Uploading invoice...');
    const form = new FormData();
    form.append('document', fs.createReadStream(imagePath));
    
    const uploadRes = await axios.post(`${BASE_URL}/documents/upload`, form, {
      headers: {
        ...form.getHeaders(),
        Authorization: `Bearer ${token}`
      }
    });
    console.log('Upload successful:', uploadRes.data);
    const docId = uploadRes.data.data.documentId;

    console.log('5. Polling for results...');
    let status = 'processing';
    let result;
    while (status === 'processing' || status === 'uploaded') {
      await new Promise(r => setTimeout(r, 2000));
      const getRes = await axios.get(`${BASE_URL}/documents/${docId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      status = getRes.data.data.status;
      result = getRes.data;
      console.log('Current status:', status);
    }

    console.log('Final Result:', JSON.stringify(result, null, 2));

  } catch (error) {
    console.error('Test Failed:', error.response?.data || error.message);
  }
}

testApi();
