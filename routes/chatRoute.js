const express = require('express');
const multer = require('multer');
const { ingestFile } = require('../controllers/ingestController');
const { queryDocuments } = require('../controllers/queryController');
const { getStatus } = require('../controllers/statusController');
// BONUS
const { dbIngestController } = require('../controllers/dbIngestController');

const upload = multer({ dest: 'uploads/' });

const router = express.Router();

router.post('/ingest', upload.single('file'), ingestFile);
router.post('/query', queryDocuments);
router.get('/status', getStatus);

// BONUS
router.post('/ingest-db', dbIngestController);

module.exports = router;
