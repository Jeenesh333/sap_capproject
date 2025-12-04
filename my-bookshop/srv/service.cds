using my.bookshop from '../db/schema';
using from '../app/annotation';
service CatalogService @(path: '/catalog') {
    // Make this projection read-only for now. Runtime handlers below
    // will also enforce this at the service level and log debug info.
    @odata.draft.enabled
    entity ListOfBooks as projection on bookshop.Books;
}
