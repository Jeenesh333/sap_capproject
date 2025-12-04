using { my.bookshop as db } from '../db/schema';

// We are "annotating" the Books entity to add UI metadata
annotate db.Books with @(
    UI: {
        // The Columns in the Table(List View)
        LineItem: [
            { Value: title, Label: 'Book Title' },
            { Value: author, Label: 'Author Name' },
            { Value: stock, Label: 'Stock Level' },
            { Value: price, Label: 'Price' },
            { Value: currency, Label: 'Curr' }
        ],
        //The Header of the Object Page
        HeaderInfo: {
            TypeName: 'Book',
            TypeNamePlural: 'Books',
            Title: { Value: title },
            Description: { Value: author }
        },
        // The Form in the Object Page
        Facets  : [
            {
                $Type: 'UI.ReferenceFacet',
                Label: 'Book Details',
                Target: '@UI.FieldGroup#BookDetails'
            }
        ],
        // Field Inside the Form
        FieldGroup#BookDetails: {
            Data: [
                { Value: title, Label: 'Title' },
                { Value: description, Label: 'Description' },
                { Value: author, Label: 'Author' },
                { Value: stock, Label: 'Stock' },
                { Value: price, Label: 'Price' },
                { Value: currency, Label: 'Currency' }
            ]
        }
    }
);