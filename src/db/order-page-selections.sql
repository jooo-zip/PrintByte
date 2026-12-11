CREATE TABLE order_page_selections (
    order_id INTEGER PRIMARY KEY REFERENCES job_orders(id) ON DELETE CASCADE,
    total_pages INTEGER NOT NULL CHECK (total_pages BETWEEN 1 AND 1000),
    page_range TEXT NOT NULL CHECK (length(page_range) BETWEEN 1 AND 8000)
) STRICT;
