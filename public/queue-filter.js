export function filterQueue(rows, stage) {
    if (stage === "all") {
        return [...rows];
    }

    return rows.filter(row => row.status === stage);
}