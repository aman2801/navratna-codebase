export function makeUserRow(overrides: Record<string, any> = {}) {
  return {
    id:            'user-uuid-001',
    employee_id:   'EMP001',
    name:          'Rajan Sharma',
    initials:      'RS',
    role:          'sales_rep',
    password_hash: '$2a$10$abcdefghijklmnopqrstuuVGMiBIxJ3E7yqiP.yKm7yCdFwvMTGhC', // placeholder
    phone:         '9876543210',
    email:         'rajan@navratna.com',
    territory:     'Mumbai North',
    manager_name:  'Suresh Patel',
    manager_id:    'mgr-uuid-001',
    join_date:     '2023-01-15',
    avatar_path:   null,
    daily_target:  5,
    is_active:     1,
    created_at:    new Date('2023-01-15T00:00:00Z'),
    ...overrides,
  };
}

export function makeSalonRow(overrides: Record<string, any> = {}) {
  return {
    id:         'salon-uuid-001',
    name:       'Glamour Cuts',
    owner_name: 'Priya Nair',
    phone:      '9123456789',
    address:    '12 MG Road, Mumbai',
    pin_code:   '400001',
    salon_type: 'Unisex Salon',
    gps_coords: '19.0760,72.8777',
    is_active:  1,
    created_at: new Date('2023-06-01T00:00:00Z'),
    ...overrides,
  };
}

export function makeVisitRow(overrides: Record<string, any> = {}) {
  return {
    id:           'visit-uuid-001',
    salon_id:     'salon-uuid-001',
    salon_name:   'Glamour Cuts',
    address:      '12 MG Road, Mumbai',
    user_id:      'user-uuid-001',
    status:       'completed',
    visit_date:   new Date('2024-01-15'),
    start_time:   new Date('2024-01-15T09:00:00Z'),
    end_time:     new Date('2024-01-15T09:45:00Z'),
    duration_min: 45,
    gps_coords:   '19.0760,72.8777',
    gps_accuracy: 10.5,
    notes:        'Good visit',
    order_id:     null,
    synced_at:    new Date('2024-01-15T10:00:00Z'),
    created_at:   new Date('2024-01-15T09:00:00Z'),
    updated_at:   new Date('2024-01-15T09:45:00Z'),
    ...overrides,
  };
}

export function makeAttendanceRow(overrides: Record<string, any> = {}) {
  return {
    id:           'att-uuid-001',
    user_id:      'user-uuid-001',
    attend_date:  new Date('2024-01-15'),
    status:       'present',
    check_in_at:  new Date('2024-01-15T03:30:00Z'),
    check_out_at: new Date('2024-01-15T12:30:00Z'),
    ...overrides,
  };
}

export function makeProductRow(overrides: Record<string, any> = {}) {
  return {
    id:        'prod-uuid-001',
    name:      'Navratna Cool Oil',
    sku:       'NTO-100',
    brand:     'Navratna',
    unit:      '100ml',
    category:  'oil',
    price:     75.00,
    stock:     100,
    is_free:   0,
    icon:      null,
    is_active: 1,
    ...overrides,
  };
}

export function makeOrderRow(overrides: Record<string, any> = {}) {
  return {
    id:         'order-uuid-001',
    salon_id:   'salon-uuid-001',
    salon_name: 'Glamour Cuts',
    user_id:    'user-uuid-001',
    total:      225.00,
    synced_at:  new Date('2024-01-15T10:00:00Z'),
    created_at: new Date('2024-01-15T10:00:00Z'),
    updated_at: new Date('2024-01-15T10:00:00Z'),
    ...overrides,
  };
}

export function makeOrderItemRow(overrides: Record<string, any> = {}) {
  return {
    id:           'item-uuid-001',
    order_id:     'order-uuid-001',
    product_id:   'prod-uuid-001',
    product_name: 'Navratna Cool Oil',
    sku:          'NTO-100',
    price:        75.00,
    quantity:     3,
    ...overrides,
  };
}

export function makeNotificationRow(overrides: Record<string, any> = {}) {
  return {
    id:         'notif-uuid-001',
    user_id:    'user-uuid-001',
    type:       'assignment',
    title:      'New Assignment',
    body:       'You have 3 new salon assignments for today.',
    is_read:    0,
    created_at: new Date('2024-01-15T08:00:00Z'),
    ...overrides,
  };
}

export function makeRefreshTokenRow(overrides: Record<string, any> = {}) {
  return {
    id:         'rt-uuid-001',
    user_id:    'user-uuid-001',
    token:      'mock-refresh-token-value',
    expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    ...overrides,
  };
}

export function makeAssignmentRow(overrides: Record<string, any> = {}) {
  return {
    id:            'assign-uuid-001',
    user_id:       'user-uuid-001',
    user_name:     'Rajan Sharma',
    salon_id:      'salon-uuid-001',
    salon_name:    'Glamour Cuts',
    assigned_date: new Date('2024-01-15'),
    visit_id:      null,
    assigned_by:   'admin-uuid-001',
    ...overrides,
  };
}
