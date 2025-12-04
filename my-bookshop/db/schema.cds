using { Currency, managed } from '@sap/cds/common';
namespace my.bookshop;


entity Books: managed{
    key ID : Integer;
    title  : String(100);
    description : String(500);
    author : String(100);
    stock  : Integer;
    price  : Decimal(10,2);
    currency : Currency default 'USD';
}