# 📚 Book Club

A community-driven book recommendation and review platform where members can recommend books, rate them, and share personal reviews with fellow readers.

> **Status:** Work in Progress

---

## 📖 About

Book Club is a web application that allows readers to build a shared library of recommended books. Members can recommend books — with cover images and summaries fetched automatically from the OpenLibrary API — rate books added by other members, and leave personal reviews. Non-members can browse the library freely but must join to interact with it.

---

## ✨ Features

- **Browse Library** — open to all visitors, no sign in required
- **Member Join & Sign In** — readers can join or sign in directly from the home page
- **Book Recommendations** — members recommend books; cover, summary and metadata are fetched automatically from the OpenLibrary API
- **Ratings** — members can rate any book in the library on a scale of 1–5
- **Personal Reviews** — optional written reviews alongside ratings
- **Book Reviews Page** — dedicated page per book showing member reviews via a dropdown selector
- **Sorting** — library can be sorted by most recently added or highest member rating
- **Pagination** — four books per page with previous/next navigation
- **Access Control** — only the member who recommended a book can remove it
- **Session Persistence** — member sign in persists across pages via express-session

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js |
| Framework | Express.js |
| Templating | EJS |
| Database | PostgreSQL |
| Styling | Bootstrap 5 |
| HTTP Client | Axios |
| Sessions | express-session |
| External API | OpenLibrary API |

---

## ⚙️ Installation & Setup

### Prerequisites
- Node.js installed
- PostgreSQL installed and running
- A PostgreSQL database created for the project

### Steps

**1. Clone the repository:**
```bash
git clone <your-repo-url>
cd book-club
```

**2. Install dependencies:**
```bash
npm install
```

**3. Create a `.env` file in the root directory:**
```env
DB_USER=your_postgres_username
DB_HOST=localhost
DB_NAME=your_database_name
DB_PASSWORD=your_postgres_password
DB_PORT=5432
SESSION_SECRET=your_secret_key
```

**4. Set up the database:**

All SQL commands needed to create the required tables are in `queries.sql` 
in the root of the project. Run this file in your PostgreSQL client (psql or pgAdmin):
```bash
psql -U postgres -d your_database_name -f queries.sql
```

**5. Start the server:**

For production:
```bash
node index.js
```

For development (auto-restarts on file changes):
```bash
nodemon index.js
```

> If nodemon is not installed, install it globally first:
> ```bash
> npm install -g nodemon
> ```

**6. Visit the app in your browser:**
```
http://localhost:3000
```

---

## 📁 Project Structure

```
├── index.js              # Main server file — routes and functions
├── views/
│   ├── index.ejs         # Home page — join, sign in, recommend book, add rating
│   ├── library.ejs       # Library page — paginated and sortable book cards
│   ├── reviews.ejs       # Book reviews page — member reviews per book│   
│   └── partials/
│       ├── header.ejs    # Shared header and navbar
│       └── footer.ejs    # Shared footer
├── public/
│   ├── styles.css        # Custom styles
│   └── bootstrap.min.css # Bootstrap 5
├── .env                  # Environment variables (not committed)
├── package.json
└── README.md
```

---

## 🔌 External API

This project uses the [OpenLibrary API](https://openlibrary.org/developers/api) to automatically fetch book metadata when a member recommends a book:

- **Search endpoint:** `https://openlibrary.org/search.json?title=...&author=...`
- **Book detail endpoint:** `https://openlibrary.org{bookKey}.json`

Fetched data includes the book cover image ID, summary and Open Library rating. If the API is unavailable, be patient until it becomes available and try again.

---

## 🚧 Planned Features

Will incorporate any feedback from any of the members of the book club.
---

## 📄 License

This project is for educational purposes.