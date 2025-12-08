const http = require('http');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const multer = require('multer');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

// ================== CLI аргументи ==================

program
  .requiredOption('-h, --host <host>')
  .requiredOption('-p, --port <port>')
  .requiredOption('-c, --cache <path>');

program.parse();
const options = program.opts();

// створюємо папку кешу, якщо її нема
if (!fs.existsSync(options.cache)) {
  fs.mkdirSync(options.cache, { recursive: true });
}

// ================== Express app ==================

const app = express();

// для JSON та x-www-form-urlencoded
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// статика для html форм і зображень
app.use(express.static(path.join(__dirname)));

// ================== Multer для фото ==================

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, options.cache),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname || '.jpg'))
});

const upload = multer({ storage });

// ================== Swagger ==================

const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Inventory Service API',
    version: '1.0.0',
    description: 'Simple inventory service for lab #6'
  },
  servers: [
    {
      url: `http://${options.host}:${options.port}`,
      description: 'Local server'
    }
  ]
};

const swaggerOptions = {
  swaggerDefinition,
  apis: ['./index.js']
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ================== "БД" в памʼяті ==================

let inventory = [];
let idCounter = 1;

// ================== ЕНДПОІНТИ ЗА МЕТОДИЧКОЮ ==================

/**
 * @swagger
 * components:
 *   schemas:
 *     InventoryItem:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *         inventory_name:
 *           type: string
 *         description:
 *           type: string
 *         photo:
 *           type: string
 */

/**
 * @swagger
 * /register:
 *   post:
 *     summary: Register new inventory item
 *     consumes:
 *       - multipart/form-data
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               inventory_name:
 *                 type: string
 *               description:
 *                 type: string
 *               photo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Created
 *       400:
 *         description: Bad Request
 */
app.post('/register', upload.single('photo'), (req, res) => {
  const { inventory_name, description } = req.body;

  if (!inventory_name) {
    return res.sendStatus(400); // 400 якщо нема імені
  }

  const item = {
    id: idCounter++,
    inventory_name,
    description: description || '',
    photo: req.file ? req.file.filename : null
  };

  inventory.push(item);
  return res.status(201).json(item); // 201 Created
});

/**
 * @swagger
 * /inventory:
 *   get:
 *     summary: Get all inventory items
 *     responses:
 *       200:
 *         description: List of items
 */
app.get('/inventory', (req, res) => {
  const result = inventory.map(i => ({
    ...i,
    photo_url: i.photo ? `/inventory/${i.id}/photo` : null
  }));
  res.json(result);
});

/**
 * @swagger
 * /inventory/{id}:
 *   get:
 *     summary: Get item by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Item found
 *       404:
 *         description: Not found
 */
app.get('/inventory/:id', (req, res) => {
  const item = inventory.find(i => i.id === Number(req.params.id));
  if (!item) return res.sendStatus(404);
  res.json({
    ...item,
    photo_url: item.photo ? `/inventory/${item.id}/photo` : null
  });
});

/**
 * @swagger
 * /inventory/{id}:
 *   put:
 *     summary: Update name/description
 *     parameters:
 *       - in: path
 *         name: id
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               inventory_name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Updated
 *       404:
 *         description: Not found
 */
app.put('/inventory/:id', (req, res) => {
  const item = inventory.find(i => i.id === Number(req.params.id));
  if (!item) return res.sendStatus(404);

  if (req.body.inventory_name) item.inventory_name = req.body.inventory_name;
  if (req.body.description) item.description = req.body.description;

  res.json(item);
});

/**
 * @swagger
 * /inventory/{id}/photo:
 *   get:
 *     summary: Get item photo
 *     parameters:
 *       - in: path
 *         name: id
 *     responses:
 *       200:
 *         description: Photo
 *       404:
 *         description: Not found
 */
app.get('/inventory/:id/photo', (req, res) => {
  const item = inventory.find(i => i.id === Number(req.params.id));
  if (!item || !item.photo) return res.sendStatus(404);

  res.setHeader('Content-Type', 'image/jpeg');
  res.sendFile(path.join(options.cache, item.photo));
});

/**
 * @swagger
 * /inventory/{id}/photo:
 *   put:
 *     summary: Update item photo
 *     consumes:
 *       - multipart/form-data
 *     parameters:
 *       - in: path
 *         name: id
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               photo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Photo updated
 *       404:
 *         description: Not found
 */
app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => {
  const item = inventory.find(i => i.id === Number(req.params.id));
  if (!item) return res.sendStatus(404);
  if (!req.file) return res.sendStatus(400);

  item.photo = req.file.filename;
  res.json(item);
});

/**
 * @swagger
 * /inventory/{id}:
 *   delete:
 *     summary: Delete item
 *     parameters:
 *       - in: path
 *         name: id
 *     responses:
 *       200:
 *         description: Deleted
 *       404:
 *         description: Not found
 */
app.delete('/inventory/:id', (req, res) => {
  const index = inventory.findIndex(i => i.id === Number(req.params.id));
  if (index === -1) return res.sendStatus(404);

  inventory.splice(index, 1);
  res.sendStatus(200);
});

/**
 * @swagger
 * /search:
 *   post:
 *     summary: Search item by ID (x-www-form-urlencoded)
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             properties:
 *               id:
 *                 type: string
 *               has_photo:
 *                 type: string
 *     responses:
 *       200:
 *         description: Found
 *       404:
 *         description: Not found
 */
app.post('/search', (req, res) => {
  const { id, has_photo } = req.body;
  const item = inventory.find(i => i.id === Number(id));
  if (!item) return res.sendStatus(404);

  const result = { ...item };
  if (has_photo) {
    result.description = `${result.description || ''} Фото: /inventory/${item.id}/photo`;
  }

  res.json(result);
});

// ================== 405 ДЛЯ НЕПІДТРИМАНИХ МЕТОДІВ ==================

app.use((req, res) => {
  res.sendStatus(405);
});

// ================== HTTP СЕРВЕР ==================

const server = http.createServer(app);

server.listen(options.port, options.host, () => {
  console.log(`Server running at http://${options.host}:${options.port}`);
});




// test npx nodemon index.js --host 127.0.0.1 --port 3000 --cache ./cache
