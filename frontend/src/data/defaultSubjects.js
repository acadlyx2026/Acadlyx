const defaultSubjects = {
  CSE: {
    1: [
      { code: "MA101", name: "Engineering Mathematics I", credits: 4, type: "theory" },
      { code: "PH101", name: "Engineering Physics", credits: 3, type: "theory" },
      { code: "CH101", name: "Engineering Chemistry", credits: 3, type: "theory" },
      { code: "CS101", name: "Programming Fundamentals", credits: 3, type: "theory" },
      { code: "ME101", name: "Engineering Graphics", credits: 2, type: "theory" },
      { code: "CS151", name: "Programming Lab", credits: 2, type: "practical" },
    ],

    2: [
      { code: "MA102", name: "Engineering Mathematics II", credits: 4, type: "theory" },
      { code: "CS102", name: "Data Structures", credits: 3, type: "theory" },
      { code: "CS103", name: "Object Oriented Programming", credits: 3, type: "theory" },
      { code: "EC102", name: "Basic Electronics", credits: 3, type: "theory" },
      { code: "EE102", name: "Basic Electrical Engineering", credits: 3, type: "theory" },
      { code: "CS152", name: "Data Structures Lab", credits: 2, type: "practical" },
    ],

    3: [
      { code: "CS201", name: "Database Management Systems", credits: 4, type: "theory" },
      { code: "CS202", name: "Operating Systems", credits: 4, type: "theory" },
      { code: "CS203", name: "Computer Organization", credits: 3, type: "theory" },
      { code: "CS204", name: "Discrete Mathematics", credits: 3, type: "theory" },
      { code: "CS205", name: "Digital Logic Design", credits: 3, type: "theory" },
      { code: "CS251", name: "DBMS Lab", credits: 2, type: "practical" },
    ],

    4: [
      { code: "CS206", name: "Computer Networks", credits: 4, type: "theory" },
      { code: "CS207", name: "Software Engineering", credits: 3, type: "theory" },
      { code: "CS208", name: "Design and Analysis of Algorithms", credits: 4, type: "theory" },
      { code: "CS209", name: "Theory of Computation", credits: 3, type: "theory" },
      { code: "CS210", name: "Microprocessors", credits: 3, type: "theory" },
      { code: "CS252", name: "Operating Systems Lab", credits: 2, type: "practical" },
    ],

    5: [
      { code: "CS301", name: "Artificial Intelligence", credits: 4, type: "theory" },
      { code: "CS302", name: "Machine Learning", credits: 4, type: "theory" },
      { code: "CS303", name: "Web Technology", credits: 3, type: "theory" },
      { code: "CS304", name: "Compiler Design", credits: 3, type: "theory" },
      { code: "CS305", name: "Cyber Security", credits: 3, type: "theory" },
      { code: "CS351", name: "Web Development Lab", credits: 2, type: "practical" },
    ],

    6: [
      { code: "CS306", name: "Cloud Computing", credits: 4, type: "theory" },
      { code: "CS307", name: "Big Data Analytics", credits: 3, type: "theory" },
      { code: "CS308", name: "Mobile Application Development", credits: 3, type: "theory" },
      { code: "CS309", name: "Computer Graphics", credits: 3, type: "theory" },
      { code: "CS310", name: "Blockchain Technology", credits: 3, type: "theory" },
      { code: "CS352", name: "Cloud Computing Lab", credits: 2, type: "practical" },
    ],

    7: [
      { code: "CS401", name: "Deep Learning", credits: 4, type: "theory" },
      { code: "CS402", name: "Data Mining", credits: 3, type: "theory" },
      { code: "CS403", name: "Internet of Things", credits: 3, type: "theory" },
      { code: "CS404", name: "Advanced Computer Networks", credits: 3, type: "theory" },
      { code: "CS405", name: "Elective I", credits: 3, type: "theory" },
      { code: "CS451", name: "Major Project I", credits: 3, type: "practical" },
    ],

    8: [
      { code: "CS406", name: "Advanced Machine Learning", credits: 4, type: "theory" },
      { code: "CS407", name: "Information Security", credits: 3, type: "theory" },
      { code: "CS408", name: "Professional Ethics", credits: 2, type: "theory" },
      { code: "CS409", name: "Entrepreneurship", credits: 2, type: "theory" },
      { code: "CS410", name: "Elective II", credits: 3, type: "theory" },
      { code: "CS452", name: "Major Project II", credits: 6, type: "practical" },
    ],
  },
};

export default defaultSubjects;