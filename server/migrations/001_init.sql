CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(80)  NOT NULL,
  email         VARCHAR(190) NOT NULL,
  phone         VARCHAR(20)  NOT NULL,
  password_hash CHAR(60)     NOT NULL,
  role          ENUM('client', 'admin') NOT NULL DEFAULT 'client',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE refresh_tokens (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  token_hash CHAR(64)     NOT NULL,
  expires_at DATETIME     NOT NULL,
  rotated_at DATETIME     NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refresh_hash (token_hash),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE services (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(80)       NOT NULL,
  description  VARCHAR(300)      NOT NULL DEFAULT '',
  price        DECIMAL(8, 2)     NOT NULL,
  duration_min SMALLINT UNSIGNED NOT NULL,
  is_active    BOOLEAN           NOT NULL DEFAULT TRUE,
  CONSTRAINT ck_services_price CHECK (price >= 0),
  CONSTRAINT ck_services_duration CHECK (duration_min BETWEEN 5 AND 480)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE barbers (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(80)  NOT NULL,
  title     VARCHAR(80)  NOT NULL DEFAULT 'Barber',
  bio       VARCHAR(300) NOT NULL DEFAULT '',
  photo_url VARCHAR(300) NULL,
  is_active BOOLEAN      NOT NULL DEFAULT TRUE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- Photos live in the database because free hosting tiers have no persistent disk.
CREATE TABLE barber_photos (
  barber_id INT UNSIGNED PRIMARY KEY,
  mime      VARCHAR(30) NOT NULL,
  data      MEDIUMBLOB  NOT NULL,
  CONSTRAINT fk_photo_barber FOREIGN KEY (barber_id) REFERENCES barbers (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE barber_services (
  barber_id  INT UNSIGNED NOT NULL,
  service_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (barber_id, service_id),
  CONSTRAINT fk_bs_barber FOREIGN KEY (barber_id) REFERENCES barbers (id) ON DELETE CASCADE,
  CONSTRAINT fk_bs_service FOREIGN KEY (service_id) REFERENCES services (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- weekday follows ISO: 1 = Monday … 7 = Sunday. Times are shop-local. No row means a day off.
CREATE TABLE working_hours (
  barber_id  INT UNSIGNED     NOT NULL,
  weekday    TINYINT UNSIGNED NOT NULL,
  start_time TIME             NOT NULL,
  end_time   TIME             NOT NULL,
  PRIMARY KEY (barber_id, weekday),
  CONSTRAINT ck_wh_weekday CHECK (weekday BETWEEN 1 AND 7),
  CONSTRAINT ck_wh_range CHECK (start_time < end_time),
  CONSTRAINT fk_wh_barber FOREIGN KEY (barber_id) REFERENCES barbers (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE time_off (
  barber_id INT UNSIGNED NOT NULL,
  day       DATE         NOT NULL,
  PRIMARY KEY (barber_id, day),
  CONSTRAINT fk_off_barber FOREIGN KEY (barber_id) REFERENCES barbers (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- starts_at / ends_at are UTC. price is a snapshot, so later price edits do not rewrite history.
-- active_start is NULL for cancelled rows, so the unique key blocks two live bookings
-- on the same chair and start time even if application-level locking is bypassed.
CREATE TABLE appointments (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  client_id    INT UNSIGNED  NOT NULL,
  barber_id    INT UNSIGNED  NOT NULL,
  service_id   INT UNSIGNED  NOT NULL,
  starts_at    DATETIME      NOT NULL,
  ends_at      DATETIME      NOT NULL,
  price        DECIMAL(8, 2) NOT NULL,
  status       ENUM('confirmed', 'completed', 'cancelled', 'no_show') NOT NULL DEFAULT 'confirmed',
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  active_start DATETIME GENERATED ALWAYS AS (IF(status = 'cancelled', NULL, starts_at)) STORED,
  UNIQUE KEY uq_appt_slot (barber_id, active_start),
  KEY ix_appt_barber_start (barber_id, starts_at),
  KEY ix_appt_client_start (client_id, starts_at),
  KEY ix_appt_start (starts_at),
  CONSTRAINT ck_appt_range CHECK (starts_at < ends_at),
  CONSTRAINT fk_appt_client FOREIGN KEY (client_id) REFERENCES users (id),
  CONSTRAINT fk_appt_barber FOREIGN KEY (barber_id) REFERENCES barbers (id),
  CONSTRAINT fk_appt_service FOREIGN KEY (service_id) REFERENCES services (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
