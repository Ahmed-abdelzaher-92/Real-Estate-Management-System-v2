-- Additive tables (visits, notifications). Created with IF NOT EXISTS, safe on an existing database.
CREATE TABLE IF NOT EXISTS visits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  property_id INT NOT NULL,
  client_id INT NOT NULL,
  agent_id INT NOT NULL,
  visit_at VARCHAR(16) NOT NULL,
  note TEXT,
  state VARCHAR(12) NOT NULL DEFAULT 'pending',
  decision_note TEXT,
  decided_by INT NULL,
  decided_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_visits_client (client_id),
  INDEX idx_visits_agent (agent_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(40) NOT NULL,
  ref_id INT NULL,
  data TEXT,
  is_read TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notifications_user (user_id, is_read)
);
