const express = require('express');
const fs = require('fs');
const path = require('path');
const { program } = require('commander');
const multer = require('multer');

program
  .requiredOption('-h, --host <host>')
  .requiredOption('-p, --port <port>')
  .requiredOption('-c, --cache <path>');

program.parse();
const options = program.opts();

if (!fs.existsSync(options.cache)) {
  fs.mkdirSync(options.cache);
}

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
  destination: options.cache,
  filename: (req, file, cb) => cb(null, Date.now() + '.jpg')
});

const upload = multer({ storage });

let inventory = [];
let idCounter = 1;

// ================== HTML ФОРМИ ==================

app.get('/RegisterForm.html', (req, res) => {
  res.send(`
  <form action="/register" method="post" enctype="multipart/form-data">
    <input name="inventory_name" placeholder="Name" required>
    <input name="description" placeholder="Description">
    <input type="file" name="photo">
    <button>Register</button>
  </form>`);
});

app.get('/SearchForm.html', (req, res) => {
  res.send(`
  <form action="/search" method="post">
    <input name="id" placeholder="ID">
    <label>With Photo <input type="checkbox" name="has_photo"></label>
    <button>Search</button>
  </form>`);
});

// ================== API ==================

app.post('/register', upload.single('photo'), (req, res) => {
  const { inventory_name, description } = req.body;
  if (!inventory_name) return res.sendStatus(400);

  const item = {
    id: idCounter++,
    inventory_name,
    description,
    photo: req.file?.filename || null
  };

  inventory.push(item);
  res.status(201).json(item);
});

app.get('/inventory', (req, res) => {
  res.json(inventory);
});

app.get('/inventory/:id', (req, res) => {
  const item = inventory.find(i => i.id == req.params.id);
  if (!item) return res.sendStatus(404);
  res.json(item);
});

app.put('/inventory/:id', (req, res) => {
  const item = inventory.find(i => i.id == req.params.id);
  if (!item) return res.sendStatus(404);

  item.inventory_name = req.body.inventory_name || item.inventory_name;
  item.description = req.body.description || item.description;

  res.json(item);
});

app.get('/inventory/:id/photo', (req, res) => {
  const item = inventory.find(i => i.id == req.params.id);
  if (!item || !item.photo) return res.sendStatus(404);

  res.setHeader('Content-Type', 'image/jpeg');
  res.sendFile(path.join(options.cache, item.photo));
});

app.put('/inventory/:id/photo', upload.single('photo'), (req, res) => {
  const item = inventory.find(i => i.id == req.params.id);
  if (!item) return res.sendStatus(404);

  item.photo = req.file.filename;
  res.json(item);
});

app.delete('/inventory/:id', (req, res) => {
  const index = inventory.findIndex(i => i.id == req.params.id);
  if (index === -1) return res.sendStatus(404);

  inventory.splice(index, 1);
  res.sendStatus(200);
});

app.post('/search', (req, res) => {
  const item = inventory.find(i => i.id == req.body.id);
  if (!item) return res.sendStatus(404);

  if (req.body.has_photo) {
    item.description += ` Фото: /inventory/${item.id}/photo`;
  }

  res.json(item);
});

// ================== 405 ==================

app.use((req, res) => {
  res.sendStatus(405);
});

app.listen(options.port, options.host, () => {
  console.log(`Server running at http://${options.host}:${options.port}`);
});
