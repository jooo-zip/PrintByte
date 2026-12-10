CREATE TABLE order_documents (
    order_id INTEGER PRIMARY KEY REFERENCES job_orders(id) ON DELETE CASCADE,
    contents BLOB NOT NULL CHECK (length(contents) BETWEEN 1 AND 5000000)
) STRICT;
