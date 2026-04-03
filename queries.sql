-- Readers table
CREATE TABLE readers (
  id          SERIAL PRIMARY KEY,
  first_name  VARCHAR(255),
  last_name   VARCHAR(255),
  date_joined TIMESTAMP
);

-- Books table
CREATE TABLE books (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(255),
  author      VARCHAR(255),
  summary     TEXT,
  cover_i     TEXT,
  ol_rating   NUMERIC(3,2),
  date_added  TIMESTAMP,
  reader_id   INTEGER REFERENCES readers(id)
);

-- Ratings table
CREATE TABLE ratings (
  id          SERIAL PRIMARY KEY,
  reader_id   INTEGER REFERENCES readers(id),
  book_id     INTEGER REFERENCES books(id),
  rating      INTEGER CHECK (rating >= 1 AND rating <= 5),
  review      TEXT,
  date_rated  TIMESTAMP DEFAULT NOW(),
  UNIQUE(reader_id, book_id)
);