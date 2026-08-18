CREATE DATABASE IF NOT EXISTS shopping_db;
USE shopping_db;

CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(250) NOT NULL,
    category VARCHAR(100) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    image_url VARCHAR(500)
);

INSERT INTO products (name, category, price, image_url) VALUES
('Wireless Headphones', 'Electronics', 99.99, 'https://via.placeholder.com/150'),
('Mechanical Keyboard', 'Electronics', 79.50, 'https://via.placeholder.com/150'),
('Gaming Mouse', 'Electronics', 49.99, 'https://via.placeholder.com/150');