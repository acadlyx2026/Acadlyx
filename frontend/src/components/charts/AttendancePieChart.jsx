import {
  PieChart,
  Pie,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

function AttendancePieChart({ summary }) {

  const data = [
    {
      name: "Present",
      value: summary?.present || 0,
    },
    {
      name: "Absent",
      value: summary?.absent || 0,
    },
    {
      name: "Late",
      value: summary?.late || 0,
    },
    {
      name: "Excused",
      value: summary?.excused || 0,
    },
  ];

  return (
    <div className="chart-card">

      <h3>Attendance Overview</h3>

      <ResponsiveContainer
        width="100%"
        height={300}
      >

        <PieChart>

          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={100}
            label
          />

          <Tooltip />

          <Legend />

        </PieChart>

      </ResponsiveContainer>

    </div>
  );
}

export default AttendancePieChart;