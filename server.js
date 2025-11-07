import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();
const app = express();

// CRITICAL: Increase limit for base64 images to prevent payload too large error
app.use(cors());
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// ✅ MongoDB Connection
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.log("❌ MongoDB connection failed:", err));

// ✅ Schema: Stores Base64 as simple String or Array of Strings
const plantSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: String,
    category: String,
    subcategory: String,
    price: Number,
    discountPrice: Number,
    stock: Number,
    sku: String,
    tags: String,
    images: [String], // Array of Base64 strings
    thumbnail: String, // Single Base64 string
    arModelUrl: String,
    plantType: String,
    lightRequirement: String,
    waterRequirement: String,
    soilType: String,
    fertilizerRecommendation: String,
    plantHeight: Number, 
    potIncluded: String, 
    plantCareTips: String,
    subscriptionAvailable: String, 
    subscriptionPrice: Number,
    subscriptionDuration: Number, 
    deliveryTime: Number, 
    returnPolicy: String,
    availabilityStatus: String,
    featuredProduct: String, 
    averageRating: { type: Number, default: 0 },
    reviews: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const Plant = mongoose.model("Plant", plantSchema);

// --- API ROUTES ---

// ✅ Get All Products (NOW INCLUDES ALL IMAGES)
app.get("/api/plants", async (req, res) => {
  try {
    // Fetch all necessary fields including images array and thumbnail
    const plants = await Plant.find().select(
      'title price discountPrice stock category subcategory thumbnail images description _id'
    );
    
    console.log(`✅ Fetched ${plants.length} products`);
    res.json(plants);
  } catch (err) {
    console.error("❌ Error fetching plants:", err);
    res.status(500).json({ 
      message: "❌ Error fetching plants", 
      error: err.message 
    });
  }
});

// ✅ Get Single Product (Full Details)
app.get("/api/plants/:id", async (req, res) => {
  try {
    const plant = await Plant.findById(req.params.id);
    if (!plant) {
      return res.status(404).json({ message: "❌ Plant not found" });
    }
    console.log(`✅ Fetched product: ${plant.title}`);
    res.json(plant);
  } catch (err) {
    console.error("❌ Error fetching plant:", err);
    res.status(500).json({ 
      message: "❌ Error fetching plant", 
      error: err.message 
    });
  }
});

// ✅ Create New Product (Receives JSON with Base64 strings)
app.post("/api/plants", async (req, res) => {
  try {
    // Validate required fields
    if (!req.body.title) {
      return res.status(400).json({ 
        message: "❌ Title is required" 
      });
    }

    const newPlant = new Plant({
      ...req.body,
      // Ensure number types are parsed correctly
      price: parseFloat(req.body.price) || 0,
      discountPrice: req.body.discountPrice 
        ? parseFloat(req.body.discountPrice) 
        : null,
      stock: parseInt(req.body.stock) || 0,
      plantHeight: req.body.plantHeight 
        ? parseInt(req.body.plantHeight) 
        : null,
      subscriptionPrice: req.body.subscriptionPrice 
        ? parseFloat(req.body.subscriptionPrice) 
        : null,
      subscriptionDuration: req.body.subscriptionDuration 
        ? parseInt(req.body.subscriptionDuration) 
        : null,
      deliveryTime: req.body.deliveryTime 
        ? parseInt(req.body.deliveryTime) 
        : null,
      
      // Ensure images is always an array
      images: Array.isArray(req.body.images) 
        ? req.body.images 
        : req.body.images 
        ? [req.body.images] 
        : [],
    });

    const savedPlant = await newPlant.save();
    console.log(`✅ New plant created: ${savedPlant.title} (ID: ${savedPlant._id})`);
    console.log(`   - Images count: ${savedPlant.images.length}`);
    console.log(`   - Has thumbnail: ${!!savedPlant.thumbnail}`);
    
    res.status(201).json({ 
      message: "✅ Product added successfully", 
      plant: savedPlant 
    });
  } catch (err) {
    console.error("❌ Error creating product:", err);
    res.status(500).json({ 
      message: "❌ Error creating product", 
      error: err.message 
    });
  }
});

// ✅ Update Product
app.put("/api/plants/:id", async (req, res) => {
  try {
    const updateData = {
      ...req.body,
      // Ensure number types are parsed correctly
      price: req.body.price ? parseFloat(req.body.price) : undefined,
      discountPrice: req.body.discountPrice 
        ? parseFloat(req.body.discountPrice) 
        : null,
      stock: req.body.stock ? parseInt(req.body.stock) : undefined,
      plantHeight: req.body.plantHeight 
        ? parseInt(req.body.plantHeight) 
        : null,
      subscriptionPrice: req.body.subscriptionPrice 
        ? parseFloat(req.body.subscriptionPrice) 
        : null,
      subscriptionDuration: req.body.subscriptionDuration 
        ? parseInt(req.body.subscriptionDuration) 
        : null,
      deliveryTime: req.body.deliveryTime 
        ? parseInt(req.body.deliveryTime) 
        : null,
      
      // Ensure images is always an array if provided
      images: req.body.images 
        ? (Array.isArray(req.body.images) 
          ? req.body.images 
          : [req.body.images])
        : undefined,
    };

    // Remove undefined values
    Object.keys(updateData).forEach(key => 
      updateData[key] === undefined && delete updateData[key]
    );

    const updated = await Plant.findByIdAndUpdate(
      req.params.id, 
      updateData,
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ 
        message: "❌ Plant not found for update" 
      });
    }

    console.log(`✅ Plant updated: ${updated.title}`);
    console.log(`   - Images count: ${updated.images.length}`);
    res.json({ message: "✅ Product updated", plant: updated });
  } catch (err) {
    console.error("❌ Error updating product:", err);
    res.status(500).json({ 
      message: "❌ Error updating product", 
      error: err.message 
    });
  }
});

// ✅ Delete Product
app.delete("/api/plants/:id", async (req, res) => {
  try {
    const deleted = await Plant.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "❌ Plant not found" });
    }
    console.log(`🗑️ Product deleted: ${deleted.title}`);
    res.json({ message: "🗑️ Product deleted successfully" });
  } catch (err) {
    console.error("❌ Error deleting product:", err);
    res.status(500).json({ 
      message: "❌ Error deleting product", 
      error: err.message 
    });
  }
});

// ✅ Health Check Endpoint
app.get("/api/health", (req, res) => {
  res.json({ 
    status: "✅ Server is running", 
    timestamp: new Date().toISOString() 
  });
});

// ✅ Start Server
const PORT = process.env.PORT || 5050;
app.listen(PORT, () => {
  console.log(`🟢 Server running on port ${PORT}`);
  console.log(`📡 API available at http://localhost:${PORT}/api/plants`);
});