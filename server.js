// Path: backend/server.js
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

dotenv.config();
const app = express();

// CRITICAL: Increase limit for base64 images
app.use(cors());
app.use(express.json({ limit: '50mb' })); 
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// ✅ MongoDB Connection
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.log("❌ MongoDB connection failed:", err));

// --- JWT UTILITY ---
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// 🛡️ Middleware to protect routes
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      const user = await User.findById(decoded.id).select('isAdmin'); 
      if (!user) {
          return res.status(401).json({ message: '❌ Not authorized, user not found' });
      }

      req.userId = decoded.id; 
      req.isAdmin = user.isAdmin; 
      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ message: '❌ Not authorized, token failed' });
    }
  }

  if (!token) {
    res.status(401).json({ message: '❌ Not authorized, no token' });
  }
};

// --- SCHEMAS ---

// 1. Plant Schema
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
    images: [String],
    thumbnail: String,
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

// 2. User Schema
const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    mobileNumber: String,
    isAdmin: { type: Boolean, default: false },
    address: { 
        name: { type: String, required: false }, 
        mobileNumber: { type: String, required: false }, 
        address: { type: String, required: false }, 
        city: { type: String, required: false }, 
        state: { type: String, required: false },
        country: { type: String, required: false },
        zip: { type: String, required: false },
        latitude: { type: Number, required: false },
        longitude: { type: Number, required: false }
    }
  },
  { timestamps: true }
);

// 3. Order Schema
const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: [{
      _id: String,
      title: String,
      price: Number,
      discountPrice: Number,
      quantity: Number,
      images: [String],
      thumbnail: String
    }],
    shipping: {
      name: String,
      email: String,
      mobileNumber: String,
      address: String,
      city: String,
      state: String,
      country: String,
      zip: String
    },
    total: { type: Number, required: true },
    status: { 
      type: String, 
      enum: ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'], 
      default: 'Pending' 
    }
  },
  { timestamps: true }
);

const Plant = mongoose.model("Plant", plantSchema);
const User = mongoose.model("User", userSchema);
const Order = mongoose.model("Order", orderSchema);

// --- AUTH ROUTES ---

// ✅ Signup Route 
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { username, password, email, mobileNumber } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "❌ User already exists with this email" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = new User({
      username,
      email,
      mobileNumber,
      password: hashedPassword,
    });

    const savedUser = await newUser.save();
    console.log(`✅ New user signed up: ${savedUser.email}`);
    
    res.status(201).json({ 
      message: "✅ Signup successful", 
      user: {
        _id: savedUser._id,
        username: savedUser.username,
        email: savedUser.email,
        mobileNumber: savedUser.mobileNumber,
        address: savedUser.address,
        isAdmin: savedUser.isAdmin, 
      },
      token: generateToken(savedUser._id)
    });
  } catch (err) {
    console.error("❌ Error during signup:", err);
    res.status(500).json({ 
      message: "❌ Error creating user", 
      error: err.message 
    });
  }
});

// ✅ Login Route 
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "❌ Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "❌ Invalid credentials" });
    }

    console.log(`✅ User logged in: ${user.email}`);

    res.status(200).json({ 
      message: "✅ Login successful", 
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
        mobileNumber: user.mobileNumber,
        address: user.address,
        isAdmin: user.isAdmin, 
      },
      token: generateToken(user._id)
    });

  } catch (err) {
    console.error("❌ Error during login:", err);
    res.status(500).json({ 
      message: "❌ Error logging in", 
      error: err.message 
    });
  }
});

// --- FORGOT PASSWORD ROUTES ---
const otpStore = new Map();

app.post("/api/auth/forgot-password/check-user", async (req, res) => {
  try {
    const { identifier } = req.body; 
    
    if (!identifier) {
      return res.status(400).json({ message: "Email or Mobile Number is required." });
    }

    const user = await User.findOne({ 
      $or: [{ email: identifier }, { mobileNumber: identifier }] 
    });

    if (!user) {
      return res.status(404).json({ message: "User not found with this email or mobile number." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 5 * 60 * 1000;
    
    const storeKey = user.email; 
    otpStore.set(storeKey, { otp, expires, identifier: user.email });
    
    console.log(`🔒 OTP generated for ${user.email} (Key: ${storeKey}): ${otp}`);

    res.status(200).json({ 
      message: "User found. A 6-digit code has been successfully 'sent' to your registered email.",
      identifier: storeKey 
    });
    
  } catch (err) {
    console.error("❌ Error in forgot password check:", err);
    res.status(500).json({ 
      message: "An unexpected error occurred during the password reset process.", 
      error: err.message 
    });
  }
});

app.post("/api/auth/forgot-password/reset", async (req, res) => {
  try {
    const { identifier, otp, newPassword } = req.body; 
    
    if (!identifier || !otp || !newPassword) {
      return res.status(400).json({ message: "Identifier, Code, and New Password are required." });
    }

    const storedOtpData = otpStore.get(identifier);

    if (!storedOtpData || storedOtpData.otp !== otp) {
      return res.status(401).json({ message: "Invalid code or code expired." });
    }
    
    if (Date.now() > storedOtpData.expires) {
      otpStore.delete(identifier); 
      return res.status(401).json({ message: "Code expired. Please try again." });
    }

    const user = await User.findOne({ email: identifier });

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    user.password = hashedPassword;
    await user.save();
    
    otpStore.delete(identifier);
    
    console.log(`✅ Password reset successful for user: ${user.email}`);
    res.status(200).json({ 
      message: "✅ Password successfully reset. You can now log in." 
    });

  } catch (err) {
    console.error("❌ Error during password reset:", err);
    res.status(500).json({ 
      message: "An unexpected error occurred during password reset.", 
      error: err.message 
    });
  }
});

// --- USER PROFILE AND ADDRESS ROUTES ---

// ✅ Update User Profile
app.put("/api/users/:id", protect, async (req, res) => { 
    try {
        if (req.params.id !== req.userId.toString()) {
            return res.status(403).json({ message: "Forbidden: Cannot update another user's profile." });
        }

        const { username, mobileNumber, address } = req.body;
        
        const updateFields = { username, mobileNumber, address };

        Object.keys(updateFields).forEach(key => updateFields[key] === undefined && delete updateFields[key]);
        
        const updatedUser = await User.findByIdAndUpdate(
            req.userId,
            updateFields,
            { new: true, runValidators: true }
        ).select('-password'); 

        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }
        
        console.log(`✅ User profile updated for: ${updatedUser.email}`);
        res.status(200).json({ 
            message: "Profile updated successfully!", 
            user: updatedUser 
        });

    } catch (err) {
        console.error("❌ Error updating user profile:", err);
        res.status(500).json({ 
            message: "❌ Failed to update user profile", 
            error: err.message 
        });
    }
});

// ✅ Get User Profile
app.get("/api/user/profile", protect, async (req, res) => {
    try {
        const user = await User.findById(req.userId).select('-password');
        
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        
        const userResponse = {
             _id: user._id,
             username: user.username,
             email: user.email,
             mobileNumber: user.mobileNumber,
             isAdmin: user.isAdmin,
             address: user.address || null 
        }
        
        console.log(`✅ Fetched profile for user: ${user.email}`);
        res.status(200).json({ user: userResponse }); 

    } catch (err) {
        console.error("❌ Error fetching user profile:", err);
        res.status(500).json({ 
            message: "❌ Failed to fetch user profile", 
            error: err.message 
        });
    }
});

// --- USER CONTROL ROUTES (UNPROTECTED) ---

// ✅ Get All Users
app.get("/api/users", async (req, res) => { 
  try {
    const users = await User.find().select('-password'); 
    console.log(`✅ Fetched ${users.length} users (Unprotected Route)`);
    res.json(users);
  } catch (err) {
    console.error("❌ Error fetching users:", err);
    res.status(500).json({ message: "❌ Error fetching users", error: err.message });
  }
});

// ✅ Delete User
app.delete("/api/users/:id", async (req, res) => { 
  try {
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "❌ User not found" });
    }
    console.log(`🗑️ User deleted: ${deleted.email} (Unprotected Route)`);
    res.json({ message: "🗑️ User deleted successfully" });
  } catch (err) {
    console.error("❌ Error deleting user:", err);
    res.status(500).json({ message: "❌ Error deleting user", error: err.message });
  }
});

// --- ORDER API ROUTES ---

// ✅ Create Order
app.post("/api/orders", async (req, res) => {
  try {
    const { userId, items, shipping, total, status } = req.body;

    if (!userId || !items || items.length === 0) {
      return res.status(400).json({ message: "❌ Missing required order data" });
    }

    const newOrder = new Order({
      userId,
      items,
      shipping,
      total,
      status: status || 'Pending'
    });

    const savedOrder = await newOrder.save();
    console.log(`✅ New order created: ${savedOrder._id} for user ${userId}`);
    
    res.status(201).json({ 
      message: "✅ Order placed successfully", 
      order: savedOrder 
    });
  } catch (err) {
    console.error("❌ Error creating order:", err);
    res.status(500).json({ 
      message: "❌ Error creating order", 
      error: err.message 
    });
  }
});

// ✅ Get Orders by User ID
app.get("/api/orders/user/:userId", async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.params.userId }).sort({ createdAt: -1 });
    console.log(`✅ Fetched ${orders.length} orders for user ${req.params.userId}`);
    res.json(orders);
  } catch (err) {
    console.error("❌ Error fetching user orders:", err);
    res.status(500).json({ 
      message: "❌ Error fetching orders", 
      error: err.message 
    });
  }
});

// ✅ Get Single Order by ID
app.get("/api/orders/:id", async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: "❌ Order not found" });
    }
    console.log(`✅ Fetched order: ${order._id}`);
    res.json(order);
  } catch (err) {
    console.error("❌ Error fetching order:", err);
    res.status(500).json({ 
      message: "❌ Error fetching order", 
      error: err.message 
    });
  }
});

// ✅ Get All Orders (Admin)
app.get("/api/orders", async (req, res) => {
  try {
    const orders = await Order.find()
      .populate('userId', 'username email')
      .sort({ createdAt: -1 });
    console.log(`✅ Fetched ${orders.length} orders (Admin)`);
    res.json(orders);
  } catch (err) {
    console.error("❌ Error fetching all orders:", err);
    res.status(500).json({ 
      message: "❌ Error fetching orders", 
      error: err.message 
    });
  }
});

// ✅ Update Order Status (Admin)
app.put("/api/orders/:id/status", async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!status) {
      return res.status(400).json({ message: "❌ Status is required" });
    }

    const validStatuses = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: "❌ Invalid status value" });
    }

    const updatedOrder = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    if (!updatedOrder) {
      return res.status(404).json({ message: "❌ Order not found" });
    }

    console.log(`✅ Order ${updatedOrder._id} status updated to: ${status}`);
    res.json({ 
      message: "✅ Order status updated", 
      order: updatedOrder 
    });
  } catch (err) {
    console.error("❌ Error updating order status:", err);
    res.status(500).json({ 
      message: "❌ Error updating order status", 
      error: err.message 
    });
  }
});

// ✅ Cancel Order
app.post("/api/orders/:id/cancel", async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ message: "❌ Order not found" });
    }

    if (order.status !== 'Pending') {
      return res.status(400).json({ 
        message: "❌ Only pending orders can be cancelled" 
      });
    }

    order.status = 'Cancelled';
    await order.save();

    console.log(`✅ Order ${order._id} cancelled`);
    res.json({ 
      message: "✅ Order cancelled successfully", 
      order 
    });
  } catch (err) {
    console.error("❌ Error cancelling order:", err);
    res.status(500).json({ 
      message: "❌ Error cancelling order", 
      error: err.message 
    });
  }
});

// --- PLANT API ROUTES ---

app.get("/api/plants", async (req, res) => {
  try {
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

app.post("/api/plants", async (req, res) => {
  try {
    if (!req.body.title) {
      return res.status(400).json({ 
        message: "❌ Title is required" 
      });
    }

    const newPlant = new Plant({
      ...req.body,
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
      
      images: Array.isArray(req.body.images) 
        ? req.body.images 
        : req.body.images 
        ? [req.body.images] 
        : [],
    });

    const savedPlant = await newPlant.save();
    console.log(`✅ New plant created: ${savedPlant.title} (ID: ${savedPlant._id})`);
    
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

app.put("/api/plants/:id", async (req, res) => {
  try {
    const updateData = {
      ...req.body,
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
      
      images: req.body.images 
        ? (Array.isArray(req.body.images) 
          ? req.body.images 
          : [req.body.images])
        : undefined,
    };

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
    res.json({ message: "✅ Product updated", plant: updated });
  } catch (err) {
    console.error("❌ Error updating product:", err);
    res.status(500).json({ 
      message: "❌ Error updating product", 
      error: err.message 
    });
  }
});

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

// ✅ Health Check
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
  console.log(`📡 Plant API available at http://localhost:${PORT}/api/plants`); 
  console.log(`🔒 Auth API available at http://localhost:${PORT}/api/auth/login`);
  console.log(`📦 Orders API available at http://localhost:${PORT}/api/orders`);
});