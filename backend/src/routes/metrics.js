const express = require('express');
const db = require('../db/connection');
const { authenticate } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    const userId = req.user.id;

    const [total]      = await db('documents').where({ uploaded_by: userId }).count('id as count');
    const [completed]  = await db('documents').where({ uploaded_by: userId, status: 'completed' }).count('id as count');
    const [needsReview]= await db('documents').where({ uploaded_by: userId, status: 'needs_review' }).count('id as count');
    const [failed]     = await db('documents').where({ uploaded_by: userId, status: 'failed' }).count('id as count');
    const [processing] = await db('documents').where({ uploaded_by: userId, status: 'processing' }).count('id as count');

    
    const userDocIds = await db('documents').where({ uploaded_by: userId }).pluck('id');

    const recentJobs = userDocIds.length > 0
      ? await db('extraction_jobs')
          .whereIn('document_id', userDocIds)
          .orderBy('created_at', 'desc')
          .limit(10)
          .select('id', 'document_id', 'status', 'started_at', 'finished_at', 'error_message')
      : [];

    const avgConfidence = userDocIds.length > 0
      ? await db('extracted_fields').whereIn('document_id', userDocIds).avg('confidence as avg').first()
      : { avg: 0 };

    res.json({
      summary: {
        total:        parseInt(total.count),
        completed:    parseInt(completed.count),
        needs_review: parseInt(needsReview.count),
        failed:       parseInt(failed.count),
        processing:   parseInt(processing.count),
      },
      avg_field_confidence: parseFloat(avgConfidence?.avg || 0).toFixed(3),
      recent_jobs: recentJobs,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: { message: err.message } });
  }
});

module.exports = router;
