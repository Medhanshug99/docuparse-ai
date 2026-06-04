

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { validateFields } = require('./src/services/validation.service');

const SAMPLE_DIR = path.join(__dirname, '../samples');
const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';

const evaluate = async () => {
  if (!fs.existsSync(SAMPLE_DIR)) {
    console.log(`[Eval] Sample directory not found at ${SAMPLE_DIR}. Create it and add sample invoices to run benchmark.`);
    return;
  }

  const files = fs.readdirSync(SAMPLE_DIR).filter(f => f.endsWith('.jpg') || f.endsWith('.png'));
  
  if (files.length === 0) {
    console.log('[Eval] No sample images found in the samples directory.');
    return;
  }

  let totalProcessed = 0;
  let totalConfidence = 0;

  console.log('--- Starting Document Extraction Benchmark ---\n');

  for (const file of files) {
    const filePath = path.join(SAMPLE_DIR, file);
    console.log(`Processing: ${file}...`);
    
    try {
      const startTime = Date.now();
      
      const mlResponse = await axios.post(`${ML_SERVICE_URL}/predict`, {
        image_path: filePath
      });

      if (!mlResponse.data.success) {
        throw new Error('ML Service failed to process document');
      }

      const rawFields = mlResponse.data.data;
      const { fieldValidation, flags } = validateFields(rawFields);
      
      const duration = Date.now() - startTime;
      
      console.log(`  -> Finished in ${duration}ms.`);
      
      
      let docConfSum = 0;
      let fieldCount = 0;
      for (const k in fieldValidation) {
        docConfSum += fieldValidation[k].confidence;
        fieldCount++;
      }
      
      const avgFieldConf = fieldCount > 0 ? (docConfSum / fieldCount) : 0;
      totalConfidence += avgFieldConf;
      totalProcessed++;
      
      console.log(`  -> Avg Field Confidence: ${(avgFieldConf * 100).toFixed(1)}%`);
      console.log(`  -> Found fields: ${Object.keys(fieldValidation).join(', ')}`);
      console.log(`  -> Flags: ${flags.join(', ') || 'None'}\n`);

    } catch (e) {
      console.error(`  -> Error processing ${file}:`, e.message);
    }
  }

  if (totalProcessed > 0) {
    console.log('--- Benchmark Results ---');
    console.log(`Total Documents Processed: ${totalProcessed}`);
    console.log(`Overall Average Extraction Confidence: ${((totalConfidence / totalProcessed) * 100).toFixed(1)}%`);
  }
};

evaluate().then(() => process.exit(0)).catch(e => {
  console.error(e);
  process.exit(1);
});
