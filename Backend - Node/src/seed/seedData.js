const bcrypt = require('bcryptjs');
const Department = require('../models/Department');
const User = require('../models/User');

async function seedIfEmpty() {
  const defaultPasswordHash = await bcrypt.hash('123456', 10);

  // Backfill passwordHash for any existing users seeded before auth was added
  await User.updateMany(
    { passwordHash: { $exists: false } },
    { $set: { passwordHash: defaultPasswordHash } }
  );

  const deptCount = await Department.countDocuments();
  if (deptCount > 0) {
    return;
  }

  console.log('[Seed] Database is empty. Seeding Departments and Users...');

  const departments = await Department.insertMany([
    {
      name: 'IT & Infrastructure',
      code: 'IT',
      description: 'Hardware, software, network & access requests',
      defaultRoutingMode: 'BY_SETTINGS',
    },
    {
      name: 'Human Resources',
      code: 'HR',
      description: 'Onboarding, payroll, leave & employee relations',
      defaultRoutingMode: 'ALL_DEPARTMENT',
    },
    {
      name: 'Finance & Accounting',
      code: 'FIN',
      description: 'Invoices, budgets, reimbursements & payroll',
      defaultRoutingMode: 'BY_SETTINGS',
    },
    {
      name: 'Operations & Facilities',
      code: 'OPS',
      description: 'Office facilities, logistics & vendor requests',
      defaultRoutingMode: 'ALL_DEPARTMENT',
    },
  ]);

  const deptByCode = Object.fromEntries(departments.map((d) => [d.code, d]));

  await User.insertMany([
    {
      name: 'Ahmed Hassan (System Admin)',
      email: 'ahmed.it@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#6366f1',
      departmentId: deptByCode.IT._id,
      role: 'admin',
      notificationSettings: {
        receiveAllDeptRequests: true,
        receiveUrgentOnly: false,
        subscribedCategories: ['hardware', 'software', 'access', 'general'],
        notifyOnChatMessages: true,
      },
    },
    {
      name: 'Sara Ali (IT Support)',
      email: 'sara.it@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#10b981',
      departmentId: deptByCode.IT._id,
      role: 'member',
      notificationSettings: {
        receiveAllDeptRequests: true,
        receiveUrgentOnly: false,
        subscribedCategories: ['hardware', 'software'],
        notifyOnChatMessages: true,
      },
    },
    {
      name: 'Karim Nabil (IT Security)',
      email: 'karim.it@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#f59e0b',
      departmentId: deptByCode.IT._id,
      role: 'member',
      notificationSettings: {
        receiveAllDeptRequests: false,
        receiveUrgentOnly: true,
        subscribedCategories: ['access'],
        notifyOnChatMessages: true,
      },
    },
    {
      name: 'Omar Khaled (HR Manager)',
      email: 'omar.hr@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#ec4899',
      departmentId: deptByCode.HR._id,
      role: 'manager',
      notificationSettings: {
        receiveAllDeptRequests: true,
        receiveUrgentOnly: false,
        subscribedCategories: ['payroll', 'general'],
        notifyOnChatMessages: true,
      },
    },
    {
      name: 'Nour Adel (HR Specialist)',
      email: 'nour.hr@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#8b5cf6',
      departmentId: deptByCode.HR._id,
      role: 'member',
      notificationSettings: {
        receiveAllDeptRequests: true,
        receiveUrgentOnly: false,
        subscribedCategories: ['general'],
        notifyOnChatMessages: true,
      },
    },
    {
      name: 'Mona Tarek (Finance Lead)',
      email: 'mona.fin@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#06b6d4',
      departmentId: deptByCode.FIN._id,
      role: 'manager',
      notificationSettings: {
        receiveAllDeptRequests: true,
        receiveUrgentOnly: false,
        subscribedCategories: ['payroll', 'general'],
        notifyOnChatMessages: true,
      },
    },
    {
      name: 'Youssef Samy (Accountant)',
      email: 'youssef.fin@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#14b8a6',
      departmentId: deptByCode.FIN._id,
      role: 'member',
      notificationSettings: {
        receiveAllDeptRequests: false,
        receiveUrgentOnly: false,
        subscribedCategories: ['payroll'],
        notifyOnChatMessages: false,
      },
    },
    {
      name: 'Hossam Fathy (Ops Manager)',
      email: 'hossam.ops@company.com',
      passwordHash: defaultPasswordHash,
      avatarColor: '#f97316',
      departmentId: deptByCode.OPS._id,
      role: 'manager',
      notificationSettings: {
        receiveAllDeptRequests: true,
        receiveUrgentOnly: false,
        subscribedCategories: ['facilities', 'general'],
        notifyOnChatMessages: true,
      },
    },
  ]);

  console.log('[Seed] Seeded 4 departments and 8 users (password: 123456).');
}

module.exports = { seedIfEmpty };
