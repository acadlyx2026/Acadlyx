import Loader from "./Loader";

function Table({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = "No records found",
  rowKey = "id",
  className = "",
}) {
  if (loading) {
    return (
      <div className="acadlyx-table-state">
        <Loader text="Loading records..." />
      </div>
    );
  }

  return (
    <div
      className={`acadlyx-table-container ${className}`}
    >
      <div className="acadlyx-table-scroll">
        <table className="acadlyx-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {data.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(columns.length, 1)}
                  className="acadlyx-empty-cell"
                >
                  <div className="acadlyx-empty-state">
                    <strong>{emptyMessage}</strong>
                    <p>There are no records to display.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, index) => (
                <tr
                  key={
                    row[rowKey] ??
                    row.studentId ??
                    row.teacherId ??
                    index
                  }
                >
                  {columns.map((column) => (
                    <td key={column.key}>
                      {column.render
                        ? column.render(row)
                        : row[column.key] ?? "-"}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Table;