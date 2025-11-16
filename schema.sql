-- Schema untuk database projek_pegawai

CREATE DATABASE IF NOT EXISTS projek_pegawai;

USE projek_pegawai;

DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS schedules;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') DEFAULT 'user',
  gaji DECIMAL(10,2) DEFAULT 0,
  umur INT DEFAULT 0,
  jabatan VARCHAR(255) DEFAULT '',
  status ENUM('aktif', 'cuti') DEFAULT 'aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  day_of_week ENUM('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday') NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_user_day (user_id, day_of_week)
);

CREATE TABLE attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  date DATE NOT NULL,
  check_in_time TIME NULL,
  check_out_time TIME NULL,
  status ENUM('present', 'absent', 'late', 'half_day') DEFAULT 'absent',
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_user_date (user_id, date)
);

CREATE TABLE reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  file_path VARCHAR(500),
  file_name VARCHAR(255),
  file_size INT,
  status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
  admin_notes TEXT,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  reviewed_by INT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Insert admin default (password: 232013)
INSERT INTO users (nama, email, password, role) VALUES
('Admin', 'admin@gmail.com', '$2a$10$dnJ9Lp4t9Zb2cs19/F6ureWxzFHBmQT2enBxcTOvJqkDyZgunHLeG', 'admin');

-- Insert default schedule for admin (Monday to Friday, 8:00-17:00)
INSERT INTO schedules (user_id, day_of_week, start_time, end_time) VALUES
(1, 'monday', '08:00:00', '17:00:00'),
(1, 'tuesday', '08:00:00', '17:00:00'),
(1, 'wednesday', '08:00:00', '17:00:00'),
(1, 'thursday', '08:00:00', '17:00:00'),
(1, 'friday', '08:00:00', '17:00:00');
