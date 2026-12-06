import {orderOperations} from "./order-operations.js";
import {paymentOperations} from "./payment-operations.js";

const operations = {...orderOperations,...paymentOperations};
export const isFeatureOperation = name => Object.hasOwn(operations,name);

export function executeFeature(db,name,args) {
    db.exec("BEGIN IMMEDIATE");
    try {
        const result=operations[name](db,args);
        db.exec("COMMIT");
        return result;
    } catch(error) {
        db.exec("ROLLBACK");
        throw error;
    }
}
