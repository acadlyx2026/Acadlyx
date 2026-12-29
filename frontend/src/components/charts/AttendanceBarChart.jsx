import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

function AttendanceBarChart({ data = [] }) {

  return (
    <div className="chart-card">

      <h3>Subject-wise Attendance</h3>

      <ResponsiveContainer
        width="100%"
        height={350}
      >

        <BarChart data={data}>

          <CartesianGrid strokeDasharray="3 3" />

          <XAxis dataKey="subjectCode" />

          <YAxis
            domain={[0, 100]}
          />

          <Tooltip />

          <Bar
            dataKey="percentage"
            name="Attendance %"
          />

        </BarChart>

      </ResponsiveContainer>

    </div>
  );
}

export default AttendanceBarChart;