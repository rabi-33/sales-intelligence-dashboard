const express = require('express');
const path = require('path');
const routes = require('./routes');
const config = require('./config');

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.use('/', routes);

// Error handling
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        type: 'text',
        text: 'Sorry, I encountered an internal error.'
    });
});

module.exports = app;
