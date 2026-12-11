-- REMS schema, MySQL (System Design PDF, section 9.7; proposed tables per 9.4)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('client','agent','admin') NOT NULL DEFAULT 'client',
  national_id VARCHAR(20) UNIQUE,
  address VARCHAR(255),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  preferred_location VARCHAR(200) NULL,
  preferred_type VARCHAR(20) NULL,
  budget_max DECIMAL(14,2) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS properties (
  id INT AUTO_INCREMENT PRIMARY KEY,
  agent_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  location VARCHAR(200) NOT NULL,
  type VARCHAR(40) NOT NULL DEFAULT 'apartment',
  price DECIMAL(12,2) NOT NULL CHECK (price > 0),
  -- Proposed display attributes (not in System Design 9.4; shown on cards)
  bedrooms INT NULL,
  bathrooms INT NULL,
  area_m2 INT NULL,
  description TEXT,
  status ENUM('available','reserved','sold','rented') NOT NULL DEFAULT 'available',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- The admin reviews every listing an agent adds or changes (System Vision, section 2)
  review_status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved',
  review_note TEXT NULL,
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  FOREIGN KEY (agent_id) REFERENCES users(id),
  INDEX idx_loc (location), INDEX idx_type (type), INDEX idx_price (price), INDEX idx_status (status)
);

CREATE TABLE IF NOT EXISTS property_images (
  id INT AUTO_INCREMENT PRIMARY KEY,
  property_id INT NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS property_videos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  property_id INT NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS purchase_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  property_id INT NOT NULL,
  state ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
  note TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES users(id),
  FOREIGN KEY (property_id) REFERENCES properties(id)
);

CREATE TABLE IF NOT EXISTS transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  request_id INT NOT NULL UNIQUE,
  decided_by INT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  decision_note TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at DATETIME NULL,
  FOREIGN KEY (request_id) REFERENCES purchase_requests(id),
  FOREIGN KEY (decided_by) REFERENCES users(id)
);

-- Proposed (NC-3): contracts, installments, payments
CREATE TABLE IF NOT EXISTS contracts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT NOT NULL UNIQUE,
  terms TEXT,
  contract_date DATE,
  contract_no VARCHAR(30) NULL,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id)
);

CREATE TABLE IF NOT EXISTS feedback (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT NOT NULL UNIQUE,
  client_id INT NOT NULL,
  rating INT NOT NULL,
  comment TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (transaction_id) REFERENCES transactions(id),
  FOREIGN KEY (client_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS installments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT NOT NULL,
  due_date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  status ENUM('due','paid','overdue') NOT NULL DEFAULT 'due',
  FOREIGN KEY (transaction_id) REFERENCES transactions(id)
);

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  installment_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  paid_at DATETIME NOT NULL,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  FOREIGN KEY (installment_id) REFERENCES installments(id)
);

-- Proposed: customer inquiries (UC5 support) and audit log
CREATE TABLE IF NOT EXISTS customer_inquiries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  property_id INT NULL,
  message TEXT NOT NULL,
  state ENUM('open','answered','closed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES users(id),
  FOREIGN KEY (property_id) REFERENCES properties(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  action VARCHAR(60) NOT NULL,
  entity VARCHAR(40) NOT NULL,
  entity_id INT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Client favorites (additive table, safe to create on an existing production database)
CREATE TABLE IF NOT EXISTS favorites (
  client_id INT NOT NULL,
  property_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (client_id, property_id),
  FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

-- Photos uploaded through the app are stored in the database, not on the
-- server's disk: on Vercel the filesystem is temporary, so a file written to
-- /tmp disappears and the photo would break. Storing the bytes here keeps
-- every uploaded photo for good. Served by GET /api/media/:id.
CREATE TABLE IF NOT EXISTS media_blobs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mime VARCHAR(60) NOT NULL,
  byte_size INT NOT NULL,
  bytes LONGBLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
