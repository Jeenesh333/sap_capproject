const cds = require('@sap/cds');

module.exports = async function () {

    //Validation Before Creating or Updating a Book
    this.before(['CREATE', 'UPDATE'], 'ListOfBooks', (req) => {
        //checking if price is too low
        if(req.data.price < 0.50 && req.data.price){
            req.error(400, 'Price too low. Must be at least $0.50!');
        }
        //checking if stock is negative
        if(req.data.stock < 0 && req.data.stock){
            req.error(400, 'Stock cannot be negative!');
        }

    });

    // This code runs AFTER the data is retrieved from the database
    this.after('READ', 'ListOfBooks', (books) => {
        
        // Loop through every book that was found
        // Use a standard loop or .map
        if (!books) return;
        
        // Sometimes 'books' is a single object, sometimes an array. 
        // We ensure it is an array to be safe.
        const booksArray = Array.isArray(books) ? books : [books];

        booksArray.forEach(book => {
            // Check the stock level
            if (book.stock > 200) {
                // Modify the title dynamically
                book.title += ' -- (Overstocked!)';
                book.price *= 0.9; // Apply a 10% discount
                book.author += ' (Bestselling Author)';
            }
        });
    });
}