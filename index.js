import dotenv from "dotenv";
dotenv.config();

import express from "express";
import bodyParser from "body-parser";
import axios from "axios";
import pg from "pg";
import session from "express-session"

const app = express();
const port = 3000;

const date = new Date().getFullYear();

app.use(express.static("public"));
app.use(bodyParser.urlencoded({extended:true}));
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24}
}));

const OL_baseSearchURL = "https://openlibrary.org/search.json";

const db = new pg.Client({
  user: "postgres",
  host: "localhost",
  database: "library",
  password: "mypostgres",
  port: 5432
});

db.connect();

// write a function that returns a value of variable depending on name entered into form 
async function joinOrFindMember(req) {
  let readerInfo = {
    success: false,
    message: '',
    data: null
  };

  try {
    let { firstName, lastName, mode } = req.body;    

    if (Array.isArray(mode)) {
      mode = mode.find(m => m !== '') || null;      
    }
    
    mode = mode || null; 

    if (!mode) {
      readerInfo.message = "No mode selected.";
      return readerInfo;
    }

    // capitalise the first letter of the first and last name entries
    firstName = firstName.charAt(0).toUpperCase() + firstName.slice(1).toLowerCase();
    lastName = lastName.charAt(0).toUpperCase() + lastName.slice(1).toLowerCase();

    // Check if reader already exists
    if (mode === 'existing') {
      const existingReader = await db.query(
      "SELECT * FROM readers WHERE LOWER(TRIM(first_name)) = LOWER($1) AND LOWER(TRIM(last_name)) = LOWER($2)",
      [firstName, lastName]
    );

    if (existingReader.rows.length === 0) {
        readerInfo.message = "No reader found with that name. Have you joined yet?";
        return readerInfo;
      }

        readerInfo.success = true;
        readerInfo.message = `Welcome back, ${firstName}!`;
        readerInfo.data = existingReader.rows[0];

    } else if (mode === 'join') {
      // Check they don't already exist before inserting
      const existingReader = await db.query(
        "SELECT * FROM readers WHERE first_name = $1 AND last_name = $2",
        [firstName, lastName]
      );

      if (existingReader.rows.length > 0) {
        readerInfo.success = true;
        readerInfo.message = `Looks like you're already a member, ${firstName}! Try signing in instead.`;
        readerInfo.data = existingReader.rows[0];
        return readerInfo;
      }
      
      // Insert new reader if not found
      const newReader = await db.query(
        "INSERT INTO readers (first_name, last_name, date_joined) VALUES ($1, $2, $3) RETURNING *",
        [firstName, lastName, new Date()]
      );

      readerInfo.success = true;
      readerInfo.message = `Welcome, ${firstName}! You have joined NextChapter.`;
      readerInfo.data = newReader.rows[0];
    }

  } catch (error) {
    readerInfo.success = false;
    readerInfo.message = `Error: ${error.message}`;    
  }    
  return readerInfo;
}

// In a helper function you can reuse anywhere
function getFirstParagraph(summary) {
  if (!summary) return "No summary available";
  const firstParagraph = summary.split('\n').find(p => p.trim().length > 0);
  return firstParagraph || summary.substring(0, 300);
}

// extract book information from openlibrary API and insert into postgres table
async function getBookDetails(req) {
  let addedBookInfo = {
    success: false,
    message: '',
    data: null
  };

  try{
    let {title, author, dateAdded, readerId } = req.body;    
    
    let response = await axios.get(`${OL_baseSearchURL}?title=${title}&author=${author}`);      
    
    let docs = response.data.docs;

    if (!docs || docs.length === 0) {
      addedBookInfo.message = "No books found!";
      return addedBookInfo;
    }

    let firstBook = docs[0];
    const bookKey = firstBook.key;

    const descriptionResponse = await axios.get(`https://openlibrary.org${bookKey}.json`);
    const bookDescription = descriptionResponse.data;
    const summary = bookDescription.description?.value || bookDescription.description || "No summary available";

    // Get rating from Open Library ratings endpoint
    let olRating = null;
    try {
      const ratingResponse = await axios.get(`https://openlibrary.org${bookKey}/ratings.json`);
      olRating = ratingResponse.data.summary?.average 
        ? parseFloat(ratingResponse.data.summary.average.toFixed(1)) 
        : null;
    } catch {
      console.log("No rating available for this book");
    }

    const bookData = {
      title: firstBook.title,
      author_name: firstBook.author_name,
      cover_i: parseInt(firstBook.cover_i) || null,
      summary: summary,
      ol_rating: olRating,
      date_Added: new Date(req.body.dateAdded),
      reader_id: readerId || null      
    };

    const result = await db.query(
      "INSERT INTO books (title, author, cover_i, summary, ol_rating, date_added, reader_id) VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING *", 
      [bookData.title, bookData.author_name, bookData.cover_i, 
        bookData.summary, bookData.ol_rating, bookData.date_Added, bookData.reader_id],      
    );

    addedBookInfo.success = true;
    addedBookInfo.message = "Book added successfully!";
    addedBookInfo.data = bookData;
    
  } catch (error) {
    addedBookInfo.success = false;
    addedBookInfo.message = `Error: ${error.message}`;         
  }
  return addedBookInfo;
};

// this gets books stored in books table and displays them on library page
async function showBooks(sort = "recency", page = 1, limit = 4) {
  const offset = (page - 1) * limit;

  const orderColumn = sort === "rating" ? "ol_rating DESC NULLS LAST" : "b.date_added DESC";
  
  try {
      const [booksResult, countResult] = await Promise.all([
      db.query(
        `SELECT b.*,
          ROUND(AVG(r.rating), 1) AS member_avg_rating,
          COUNT(r.id) AS rating_count
         FROM books b
         LEFT JOIN ratings r ON b.id = r.book_id
         GROUP BY b.id
         ORDER BY ${orderColumn} 
         LIMIT $1 OFFSET $2`, 
        [limit, offset]
      ),
      db.query("SELECT COUNT(*) FROM books")
    ]);    

    const totalBooks = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalBooks / limit);

    return {
      books: booksResult.rows,
      currentPage: page,
      totalPages: totalPages,
      sort: sort
    };
  } catch (error) {
    console.log("Error in the function showing books:", error.message);
    throw error;
  }  
}

async function addOrUpdateRating(req) {
  let ratingInfo = {
    success: false,
    message: '',
    data: null
  };

  try {
    let { bookTitle, bookAuthor, rating, review, bookId } = req.body;
    const readerId = req.session.memberDetails?.data?.id;

    // Must be signed in
    if (!readerId) {
      ratingInfo.message = "You must be signed in to rate a book.";
      return ratingInfo;
    }

    // Validate rating
    const ratingValue = parseInt(rating);
    if (isNaN(ratingValue) || ratingValue < 1 || ratingValue > 5) {
      ratingInfo.message = "Rating must be a number between 1 and 5.";
      return ratingInfo;
    }    

    let book;

    if (bookId) {
      const parsedBookId = parseInt(bookId, 10);

      if (isNaN(parsedBookId)) {
        ratingInfo.message = "Invalid book reference.";
        return ratingInfo;
      }

      // Came from library — use bookId directly, no lookup needed
      const bookResult = await db.query(
        "SELECT * FROM books WHERE id = $1", 
        [parsedBookId]
      );

      if (bookResult.rows.length === 0) {
        ratingInfo.message = "Book not found.";
        return ratingInfo;
      }
      book = bookResult.rows[0];    

    } else {      
      // Came from form directly - look up by title and author
      const bookResult = await db.query(
        `SELECT * FROM books 
        WHERE LOWER(TRIM(title)) = LOWER(TRIM($1)) 
        AND LOWER(TRIM(author)) = LOWER(TRIM($2))`,
        [bookTitle, bookAuthor]
      );
      if (bookResult.rows.length === 0) {
        ratingInfo.message = "Book not found in library. Please check the title and author.";
        return ratingInfo;
      }
      book = bookResult.rows[0];
    }

    // Insert or update rating — if reader already rated this book, update it
    const result = await db.query(
      `INSERT INTO ratings (reader_id, book_id, rating, review, date_rated)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (reader_id, book_id) 
       DO UPDATE SET rating = $3, review = $4, date_rated = NOW()
       RETURNING *`,
      [readerId, book.id, ratingValue, review || null]
    );

    ratingInfo.success = true;
    ratingInfo.message = result.rows[0].date_rated > result.rows[0].date_rated 
      ? `Your rating for "${book.title}" has been updated!`
      : `Your rating for "${book.title}" has been submitted!`;
    ratingInfo.data = {
      ...result.rows[0],
      book_title: book.title,
      book_author: book.author
    };

  } catch (error) {
    ratingInfo.success = false;
    ratingInfo.message = `Error: ${error.message}`;    
  }

  return ratingInfo;
}

app.get("/", async(req, res) => { 
    
  let selectedBook = null;

  if (req.query.bookId) {
    const bookId = parseInt(req.query.bookId, 10);    

    if (!isNaN(bookId)) {
      const bookResult = await db.query(
        "SELECT * FROM books WHERE id = $1",
        [parseInt(req.query.bookId)]
      );      
      selectedBook = bookResult.rows[0] || null;        
    }    
  }

  res.render("index.ejs", {
    year: date,  
    memberDetails: req.session.memberDetails || null,
    mode: req.query.mode || null,
    bookId: req.query.bookId || null,
    selectedBook,
    ratingsDetails: null,
    error: null     
   });
});

app.post("/", async (req, res) => {

  let readerInfo;
  try {
    readerInfo = await joinOrFindMember(req);

    if (readerInfo.success) {
      req.session.memberDetails = readerInfo;
    }
    res.render("index.ejs", {
      year: date,
      memberDetails: req.session.memberDetails || null,
      mode: req.body.mode,
      error: null      
    });
  } catch (error) {
    console.log("Error processing reader information", error.message);
    res.render("index.ejs", {
      year: date,
      memberDetails: null,
      error: error.message,
      mode: req.body.mode
    });
  }
});

app.get("/library", async(req, res) => {
  
  try {
    const sort = req.query.sort || "recency";
    const page = parseInt(req.query.page, 10) || 1;
    const deleted = req.query.deleted || false;

    const libraryData = await showBooks(sort, page);    

    res.render("library.ejs", {
      year: date,
      memberDetails: req.session.memberDetails || null,
      mode: null,      
      ...libraryData,
      getFirstParagraph,
      deleted
    });

    } catch (error) {
      res.render("library.ejs", {
      year: date,      
      memberDetails: req.session.memberDetails || null,
      mode: req.query.mode || null,
      books: [],
      currentPage: 1,
      totalPages: 0,
      sort: "recency",
      error: error.message
    });
  }  
});

app.post("/library", async(req, res) => {
  
  try {
    await getBookDetails(req);
    res.redirect("/library");
    
    } catch (error) {    
      console.log("Error adding book:", error.message);           
    }     
});

app.post("/rating", async (req, res) => {
  
  try {
    const ratingInfo = await addOrUpdateRating(req);
    res.render("index.ejs", {
      year: date,
      memberDetails: req.session.memberDetails || null,
      mode: null,
      ratingDetails: ratingInfo,
      error: null
    });
  } catch (error) {
    console.log("Error processing rating:", error.message);
    res.render("index.ejs", {
      year: date,
      memberDetails: req.session.memberDetails || null,
      mode: null,
      ratingDetails: null,
      error: error.message
    });
  }
});

app.get("/reviews/:bookId", async (req, res) => {

  try {
    const bookId = parseInt(req.params.bookId);

    // Get book details
    const bookResult = await db.query(
      "SELECT * FROM books WHERE id = $1", 
      [bookId]
    );

    if (bookResult.rows.length === 0) {
      return res.redirect("/library");
    }

    // Get all reviews with reader names
    const reviewsResult = await db.query(
      `SELECT r.rating, r.review, r.date_rated,
              rd.first_name, rd.last_name
       FROM ratings r
       JOIN readers rd ON r.reader_id = rd.id
       WHERE r.book_id = $1
       AND r.review IS NOT NULL
       ORDER BY r.date_rated DESC`,
      [bookId]
    );

    res.render("reviews.ejs", {
      year: date,
      memberDetails: req.session.memberDetails || null,
      mode: null,
      book: bookResult.rows[0],
      reviews: reviewsResult.rows
    });

  } catch (error) {
    console.log("Error fetching reviews:", error.message);
    res.redirect("/library");
  }
  
});

app.post("/delete/:id", async (req, res) => {

  try {
    const bookId = parseInt(req.params.id);
    const readerId = req.session.memberDetails?.data?.id;

    // Must be signed in
    if (!readerId) {
      return res.redirect("/library");
    }

    // Check book exists AND belongs to this reader
    const bookCheck = await db.query(
      "SELECT * FROM books WHERE id = $1 AND reader_id = $2",
      [bookId, readerId]
    );

    if (bookCheck.rows.length === 0) {
      // Book either doesn't exist or belongs to another reader
      return res.redirect("/library");
    }

    // Delete ratings first due to foreign key constraint
    await db.query("DELETE FROM ratings WHERE book_id = $1", [bookId]);
    
    // Then delete the book
    await db.query("DELETE FROM books WHERE id = $1 AND reader_id = $2", [bookId, readerId]);

    // res.redirect("/library");
    res.redirect("/library?deleted=true");

  } catch (error) {
    console.log("Error deleting book:", error.message);
    res.redirect("/library");
  }
});

app.get("/signout", (req, res) => {
  req.session.destroy();
  res.redirect("/");
});

app.listen(port, () => {
  console.log(`Server running on port http://localhost:${port}`);
});