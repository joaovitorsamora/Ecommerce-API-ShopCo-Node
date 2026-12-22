import express from "express";
import path from "path";
import cors from "cors";
import { fileURLToPath } from "url";
import { Pool } from "pg";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { products, testimonials } from "./src/catalog.mjs";
dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const SALT_ROUNDS = 10;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(cors());
app.use(express.json());
app.use("/images", express.static(path.join(__dirname, "public/images")));
app.use(express.static(path.join(__dirname, "public/images")));
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});
const db = { products, testimonials };
app.post("/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const existingUser = await pool.query("SELECT * FROM users WHERE email=$1", [email]);
    if (existingUser.rows.length)
      return res.status(400).json({ error: "Email already registered" });
    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const result = await pool.query(
      "INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email",
      [name, email, hashedPassword]
    );
    res.status(201).json({ message: "User registered", user: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});
app.post("/auth/login", async (req, res) => {
  const { email, password } = req.body;
  try {
    const userResult = await pool.query("SELECT * FROM users WHERE email=$1", [email]);
    const user = userResult.rows[0];
    if (!user) return res.status(400).json({ error: "Invalid credentials" });
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) return res.status(400).json({ error: "Invalid credentials" });
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "1h" });
    res.status(200).json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: "No token provided" });
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
};
app.get("/profile", authMiddleware, async (req, res) => {
  try {
    const userResult = await pool.query(
      "SELECT id, name, email FROM users WHERE id=$1",
      [req.user.id]
    );
    res.json(userResult.rows[0]);
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});
app.post("/cart", authMiddleware, async (req, res) => {
  const { productId, quantity } = req.body;
  try {
    const result = await pool.query(
      "INSERT INTO cart (user_id, product_id, quantity) VALUES ($1, $2, $3) RETURNING *",
      [req.user.id, productId, quantity]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});
app.get("/cart", authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM cart WHERE user_id=$1",
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});
app.get("/products", (req, res) => {
  res.status(200).json(db.products);
});
app.get("/products/category/:category", (req, res) => {
  const { category } = req.params;
  const products = db.products.filter((p) => p.style === category);
  if (!products.length) return res.status(404).json({ error: "Category not found" });
  res.json(products);
});
app.get("/products/:id", (req, res) => {
  const { id } = req.params;
  const product = db.products.find((p) => p.id === parseInt(id));
  if (!product) return res.status(404).json({ error: "Product not found" });
  res.json(product);
});
app.post("/products", (req, res) => {
  const newProduct = { id: Date.now(), ...req.body };
  db.products.push(newProduct);
  res.status(201).json(newProduct);
});
app.put("/products/:id", (req, res) => {
  const { id } = req.params;
  const index = db.products.findIndex((p) => p.id === parseInt(id));
  if (index === -1) {
    return res.status(404).json({ error: "Product not found" });
  }
  db.products[index] = { ...db.products[index], ...req.body };
  res.status(200).json(db.products[index]);
});
app.delete("/products/:id", (req, res) => {
  const { id } = req.params;
  const index = db.products.findIndex((p) => p.id === parseInt(id));
  if (index === -1) {
    return res.status(404).json({ error: "Product not found" });
  }
  db.products.splice(index, 1);
  res.status(204).send();
});
app.get("/products/:id/image", (req, res) => {
  const { id } = req.params;
  const product = db.products.find((p) => p.id === parseInt(id));
  if (!product || !product.image?.[0]) return res.status(404).json({ error: "Image not found" });
  const imagePath = path.join(__dirname, "public/images", product.image[0].replace(/^\/images\//, ""));
  res.sendFile(imagePath);
});
app.get("/products/:id/starsReviewImage", (req, res) => {
  const { id } = req.params;
  const product = db.products.find((p) => p.id === parseInt(id));
  if (!product || !product.starsReviewImage) return res.status(404).json({ error: "Stars review image not found" });
  const imagePath = path.join(__dirname, "public/images", product.starsReviewImage);
  res.sendFile(imagePath);
});
app.get("/testimonials", (req, res) => {
  res.status(200).json(db.testimonials);
});
app.post("/testimonials", (req, res) => {
  const newTestimonial = { id: Date.now(), ...req.body };
  db.testimonials.push(newTestimonial);
  res.status(201).json(newTestimonial);
});
app.get("/testimonials/:id", (req, res) => {
  const { id } = req.params;
  const testimonial = db.testimonials.find((t) => t.id === parseInt(id));
  if (!testimonial) return res.status(404).json({ error: "Testimonial not found" });
  res.json(testimonial);
});
app.get("/products/:id/image", (req, res) => {
  const { id } = req.params;
  const product = db.products.find((p) => p.id === parseInt(id));
  if (!product || !product.image?.[0]) {
    return res.status(404).json({ error: "Image not found" });
  }
  const imagePath = path.join(__dirname, "public/images", product.image[0].replace(/^\/images\//, ""));
  res.sendFile(imagePath);
});
app.get("/products/:id/starsReviewImage", (req, res) => {
  const { id } = req.params;
  const product = db.products.find((p) => p.id === parseInt(id));
  if (!product || !product.starsReviewImage) {
    return res.status(404).json({ error: "Stars review image not found" });
  }
  const imagePath = path.join(__dirname, "public/images", product.starsReviewImage);
  res.sendFile(imagePath);
});
app.get("/testimonials/:id/verification", (req, res) => {
  const { id } = req.params;
  const testimonial = db.testimonials.find((t) => t.id === parseInt(id));
  if (!testimonial || !testimonial.verificationImage) return res.status(404).json({ error: "Verification image not found" });
  const imagePath = path.join(__dirname, "public/images", testimonial.verificationImage);
  res.sendFile(imagePath);
});
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
