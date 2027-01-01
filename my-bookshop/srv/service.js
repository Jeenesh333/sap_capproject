module.exports = async function () {

    //Validation Before Creating or Updating a Book
    this.before(['CREATE', 'UPDATE'], 'ListOfBooks', (req) => {
        //checking if price is too low (including 0 and negative values)
        if (req.data.price !== undefined && req.data.price !== null) {
            const price = Number(req.data.price);
            if (!Number.isFinite(price) || price < 0.50) {
                req.error(400, 'Price too low. Must be at least $0.50!');
            }
        }
        //checking if stock is negative
        if (req.data.stock !== undefined && req.data.stock !== null) {
            const stock = Number(req.data.stock);
            if (!Number.isFinite(stock) || stock < 0) {
                req.error(400, 'Stock cannot be negative!');
            }
        }
    });

    // This code runs AFTER the data is retrieved from the database
    this.after('READ', 'ListOfBooks', (books) => {
        if (!books) return;

        // Sometimes 'books' is a single object, sometimes an array.
        const booksArray = Array.isArray(books) ? books : [books];

        booksArray.forEach(book => {
            if (book.stock > 200) {
                if (book.title !== undefined) book.title += ' -- (Overstocked!)';
                if (book.price !== undefined && book.price !== null) {
                    book.price = Math.round(Number(book.price) * 0.9 * 100) / 100;
                }
                if (book.author !== undefined) book.author += ' (Bestselling Author)';
            }
        });
    });
}