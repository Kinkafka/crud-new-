// server.js - Server utama aplikasi manajemen pegawai

require('dotenv').config(); // Load konfigurasi .env
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const db = require('./db');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware umum
app.use(express.urlencoded({ extended: true })); // Parsing form HTML
app.use(express.static('public')); // File statis
app.use('/uploads', express.static('uploads')); // File uploads
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Konfigurasi multer untuk upload file
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /pdf|doc|docx|xls|xlsx|ppt|pptx|txt|jpg|jpeg|png/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('File type not allowed'));
    }
  }
});

// Middleware session
app.use(session({
  secret: process.env.SESSION_SECRET || 'default_secret',
  resave: false,
  saveUninitialized: false
}));

// Middleware auth
function isAuthenticated(req, res, next) {
  if (req.session.user) {
    // Refresh user data from database to sync with admin changes
    const query = 'SELECT * FROM users WHERE id = ?';
    db.query(query, [req.session.user.id], (err, results) => {
      if (!err && results.length > 0) {
        req.session.user = {
          id: results[0].id,
          nama: results[0].nama,
          role: results[0].role,
          gaji: results[0].gaji,
          umur: results[0].umur,
          jabatan: results[0].jabatan,
          status: results[0].status
        };
      }
      return next();
    });
  } else {
    res.redirect('/');
  }
}

// === ROUTE UTAMA ===
app.get('/', (req, res) => {
  if (req.session.user) {
    return req.session.user.role === 'admin'
      ? res.redirect('/admin')
      : res.redirect('/user');
  }
  res.redirect('/login');
});

// === LOGIN ===
app.get('/login', (req, res) => {
  res.render('login');
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const query = 'SELECT * FROM users WHERE email = ?';
  db.query(query, [email], (err, results) => {
    if (err) return res.status(500).send('Server error');
    if (results.length === 0) return res.render('login', { error: 'Email tidak ditemukan' });

    const user = results[0];
    if (bcrypt.compareSync(password, user.password)) {
      req.session.user = { id: user.id, nama: user.nama, role: user.role };
      return user.role === 'admin'
        ? res.redirect('/admin')
        : res.redirect('/user');
    } else {
      return res.render('login', { error: 'Password salah' });
    }
  });
}); // ✅ DITUTUP DI SINI, sebelumnya hilang

// === REGISTER ===
app.get('/register', (req, res) => {
  res.render('register');
});

app.post('/register', (req, res) => {
  const { nama, email, password } = req.body;
  if (!nama || !email || !password)
    return res.render('register', { error: 'Semua field harus diisi' });
  if (password.length < 6)
    return res.render('register', { error: 'Password minimal 6 karakter' });

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email))
    return res.render('register', { error: 'Format email tidak valid' });

  const hashedPassword = bcrypt.hashSync(password, 10);
  const query = `
    INSERT INTO users (nama, email, password, role, gaji, umur, jabatan, status)
    VALUES (?, ?, ?, 'user', 0, 0, '', 'aktif')
  `;
  db.query(query, [nama, email, hashedPassword], (err) => {
    if (err) {
      if (err.code === 'ER_DUP_ENTRY')
        return res.render('register', { error: 'Email sudah terdaftar' });
      return res.status(500).send('Gagal registrasi');
    }
    res.redirect('/login');
  });
});



// === LOGOUT ===
app.get('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).send('Logout gagal');
    res.redirect('/');
  });
});

// === ADMIN ROUTES ===
app.get('/admin', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const query = 'SELECT * FROM users';
  db.query(query, (err, users) => {
    if (err) return res.status(500).send('Server error');
    res.render('admin', { admin: req.session.user, users });
  });
});

app.get('/admin/karyawan', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const query = 'SELECT * FROM users';
  db.query(query, (err, users) => {
    if (err) return res.status(500).send('Server error');
    res.render('admin/karyawan', { admin: req.session.user, users });
  });
});

app.get('/admin/presensi', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const selectedDate = req.query.date || new Date().toISOString().split('T')[0];
  const query = `
    SELECT u.id, u.nama, u.jabatan, a.check_in_time, a.check_out_time, a.status
    FROM users u
    LEFT JOIN attendance a ON u.id = a.user_id AND a.date = ?
  `;
  db.query(query, [selectedDate], (err, results) => {
    if (err) return res.status(500).send('Server error');
    res.render('admin/presensi', { admin: req.session.user, attendance: results, today: selectedDate });
  });
});

// === ADMIN CRUD ROUTES ===

// Add new employee
app.post('/admin/add', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const { nama, email, password, umur, jabatan, gaji, status, role } = req.body;
  if (!nama || !email || !password)
    return res.render('admin', { admin: req.session.user, users: [], error: 'Nama, email, dan password harus diisi' });

  const hashedPassword = bcrypt.hashSync(password, 10);
  const query = `
    INSERT INTO users (nama, email, password, role, gaji, umur, jabatan, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  db.query(query, [nama, email, hashedPassword, role || 'user', gaji || 0, umur || 0, jabatan || '', status || 'aktif'], (err) => {
    if (err) {
      if (err.code === 'ER_DUP_ENTRY')
        return res.render('admin/karyawan', { admin: req.session.user, users: [], error: 'Email sudah terdaftar' });
      return res.status(500).send('Gagal menambah pegawai');
    }
    res.redirect('/admin/karyawan');
  });
});

// Edit employee - GET
app.get('/admin/edit/:id', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const userId = req.params.id;
  const query = 'SELECT * FROM users WHERE id = ?';
  db.query(query, [userId], (err, results) => {
    if (err || results.length === 0) return res.status(404).send('Pegawai tidak ditemukan');
    res.render('edit', { user: results[0] });
  });
});

// Edit employee - POST
app.post('/admin/edit/:id', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const userId = req.params.id;
  const { nama, email, password, gaji, umur, jabatan, status, role } = req.body;

  let query, params;
  if (password) {
    const hashedPassword = bcrypt.hashSync(password, 10);
    query = `
      UPDATE users SET nama = ?, email = ?, password = ?, gaji = ?, umur = ?, jabatan = ?, status = ?, role = ?
      WHERE id = ?
    `;
    params = [nama, email, hashedPassword, gaji, umur, jabatan, status, role, userId];
  } else {
    query = `
      UPDATE users SET nama = ?, email = ?, gaji = ?, umur = ?, jabatan = ?, status = ?, role = ?
      WHERE id = ?
    `;
    params = [nama, email, gaji, umur, jabatan, status, role, userId];
  }

  db.query(query, params, (err) => {
    if (err) {
      if (err.code === 'ER_DUP_ENTRY')
        return res.render('edit', { user: { id: userId, nama, email, gaji, umur, jabatan, status, role }, error: 'Email sudah terdaftar' });
      return res.status(500).send('Gagal update pegawai');
    }
    res.redirect('/admin/karyawan');
  });
});

// Delete employee
app.get('/admin/delete/:id', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const userId = req.params.id;
  if (userId == req.session.user.id) return res.status(400).send('Tidak bisa hapus diri sendiri');

  const query = 'DELETE FROM users WHERE id = ?';
  db.query(query, [userId], (err) => {
    if (err) return res.status(500).send('Gagal hapus pegawai');
    res.redirect('/admin/karyawan');
  });
});

// Admin laporan routes
app.get('/admin/laporan', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const query = `
    SELECT r.*, u.nama as user_name, u.jabatan
    FROM reports r
    JOIN users u ON r.user_id = u.id
    ORDER BY r.submitted_at DESC
  `;
  db.query(query, (err, reports) => {
    if (err) return res.status(500).send('Server error');
    res.render('admin/laporan', { admin: req.session.user, reports });
  });
});

app.post('/admin/laporan/:id/approve', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const reportId = req.params.id;
  const adminId = req.session.user.id;
  const { notes } = req.body;

  const query = `
    UPDATE reports
    SET status = 'approved', reviewed_at = NOW(), reviewed_by = ?, admin_notes = ?
    WHERE id = ?
  `;
  db.query(query, [adminId, notes || '', reportId], (err) => {
    if (err) return res.status(500).send('Server error');
    res.redirect('/admin/laporan');
  });
});

app.post('/admin/laporan/:id/reject', isAuthenticated, (req, res) => {
  if (req.session.user.role !== 'admin') return res.redirect('/user');
  const reportId = req.params.id;
  const adminId = req.session.user.id;
  const { notes } = req.body;

  const query = `
    UPDATE reports
    SET status = 'rejected', reviewed_at = NOW(), reviewed_by = ?, admin_notes = ?
    WHERE id = ?
  `;
  db.query(query, [adminId, notes || '', reportId], (err) => {
    if (err) return res.status(500).send('Server error');
    res.redirect('/admin/laporan');
  });
});



// === USER ROUTES ===
app.get('/user', isAuthenticated, (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');
  res.render('user', { user: req.session.user });
});

app.get('/user/presensi', isAuthenticated, (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');
  const userId = req.session.user.id;
  const today = new Date().toISOString().split('T')[0];
  const queryToday = 'SELECT * FROM attendance WHERE user_id = ? AND date = ?';
  const queryHistory = 'SELECT * FROM attendance WHERE user_id = ? ORDER BY date DESC LIMIT 30';
  db.query(queryToday, [userId, today], (err, todayResult) => {
    if (err) return res.status(500).send('Server error');
    db.query(queryHistory, [userId], (err, historyResult) => {
      if (err) return res.status(500).send('Server error');
      res.render('user/presensi', {
        user: req.session.user,
        todayAttendance: todayResult[0] || null,
        attendanceHistory: historyResult
      });
    });
  });
});

app.get('/user/laporan', isAuthenticated, (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');
  const userId = req.session.user.id;
  const query = `
    SELECT r.*, u.nama as reviewer_name
    FROM reports r
    LEFT JOIN users u ON r.reviewed_by = u.id
    WHERE r.user_id = ?
    ORDER BY r.submitted_at DESC
  `;
  db.query(query, [userId], (err, reports) => {
    if (err) return res.status(500).send('Server error');
    res.render('user/laporan', { user: req.session.user, reports });
  });
});

app.post('/user/laporan', upload.single('file'), isAuthenticated, (req, res) => {
  if (req.session.user.role === 'admin') return res.redirect('/admin');

  const { title, description } = req.body;
  const userId = req.session.user.id;

  if (!title || !req.file) {
    return res.render('user/laporan', {
      user: req.session.user,
      reports: [],
      error: 'Judul dan file harus diisi'
    });
  }

  const filePath = req.file.path;
  const fileName = req.file.originalname;
  const fileSize = req.file.size;

  const query = `
    INSERT INTO reports (user_id, title, description, file_path, file_name, file_size)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  db.query(query, [userId, title, description || '', filePath, fileName, fileSize], (err) => {
    if (err) {
      // Hapus file jika gagal menyimpan ke database
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      return res.render('user/laporan', {
        user: req.session.user,
        reports: [],
        error: 'Gagal mengupload laporan'
      });
    }
    res.redirect('/user/laporan');
  });
});

app.post('/user/checkin', isAuthenticated, (req, res) => {
  if (req.session.user.role === 'admin') return res.status(403).json({ success: false, message: 'Admin tidak bisa check in' });
  const userId = req.session.user.id;
  const today = new Date().toISOString().split('T')[0];
  const now = new Date().toTimeString().split(' ')[0];
  const query = `
    INSERT INTO attendance (user_id, date, check_in_time, status)
    VALUES (?, ?, ?, 'present')
    ON DUPLICATE KEY UPDATE check_in_time = VALUES(check_in_time), status = 'present'
  `;
  db.query(query, [userId, today, now], (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Check in gagal' });
    res.json({ success: true, message: 'Check in berhasil!' });
  });
});

app.post('/user/checkout', isAuthenticated, (req, res) => {
  if (req.session.user.role === 'admin') return res.status(403).json({ success: false, message: 'Admin tidak bisa check out' });
  const userId = req.session.user.id;
  const today = new Date().toISOString().split('T')[0];
  const now = new Date().toTimeString().split(' ')[0];
  const query = 'UPDATE attendance SET check_out_time = ?, status = "present" WHERE user_id = ? AND date = ?';
  db.query(query, [now, userId, today], (err) => {
    if (err) return res.status(500).json({ success: false, message: 'Check out gagal' });
    res.json({ success: true, message: 'Check out berhasil!' });
  });
});



// Jalankan server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
