import { db } from '../db';
import { UserDTO, AddressDTO, UserRole } from '@ecommerce/shared';

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  phone?: string;
  created_at: string;
  updated_at: string;
}

export class UserRepository {
  static async findByEmail(email: string): Promise<UserRecord | null> {
    return new Promise((resolve, reject) => {
      db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()], (err, row: any) => {
        if (err) return reject(err);
        resolve(row || null);
      });
    });
  }

  static async findById(id: string): Promise<UserRecord | null> {
    return new Promise((resolve, reject) => {
      db.get('SELECT * FROM users WHERE id = ?', [id], (err, row: any) => {
        if (err) return reject(err);
        resolve(row || null);
      });
    });
  }

  static async create(user: {
    id: string;
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
    role?: UserRole;
    phone?: string;
  }): Promise<UserDTO> {
    return new Promise((resolve, reject) => {
      const now = new Date().toISOString();
      const role = user.role || 'CUSTOMER';
      db.run(
        `INSERT INTO users (id, email, password_hash, first_name, last_name, role, phone, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, user.email.toLowerCase().trim(), user.passwordHash, user.firstName, user.lastName, role, user.phone || null, now, now],
        (err) => {
          if (err) return reject(err);
          resolve({
            id: user.id,
            email: user.email.toLowerCase().trim(),
            firstName: user.firstName,
            lastName: user.lastName,
            role,
            phone: user.phone,
            createdAt: now,
            updatedAt: now,
          });
        }
      );
    });
  }

  static async update(id: string, data: { firstName?: string; lastName?: string; phone?: string }): Promise<UserDTO | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const firstName = data.firstName ?? existing.first_name;
    const lastName = data.lastName ?? existing.last_name;
    const phone = data.phone !== undefined ? data.phone : existing.phone;
    const updatedAt = new Date().toISOString();

    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE users SET first_name = ?, last_name = ?, phone = ?, updated_at = ? WHERE id = ?`,
        [firstName, lastName, phone, updatedAt, id],
        (err) => {
          if (err) return reject(err);
          resolve({
            id,
            email: existing.email,
            firstName,
            lastName,
            role: existing.role,
            phone: phone || undefined,
            createdAt: existing.created_at,
            updatedAt,
          });
        }
      );
    });
  }

  static async saveRefreshToken(token: string, userId: string, expiresAt: Date): Promise<void> {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT OR REPLACE INTO refresh_tokens (token, user_id, expires_at) VALUES (?, ?, ?)`,
        [token, userId, expiresAt.toISOString()],
        (err) => {
          if (err) return reject(err);
          resolve();
        }
      );
    });
  }

  static async findRefreshToken(token: string): Promise<{ token: string; user_id: string; expires_at: string } | null> {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM refresh_tokens WHERE token = ?`, [token], (err, row: any) => {
        if (err) return reject(err);
        resolve(row || null);
      });
    });
  }

  static async deleteRefreshToken(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      db.run(`DELETE FROM refresh_tokens WHERE token = ?`, [token], (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  }

  // Address operations
  static async getAddressesByUserId(userId: string): Promise<AddressDTO[]> {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC`, [userId], (err, rows: any[]) => {
        if (err) return reject(err);
        resolve((rows || []).map(r => ({
          id: r.id,
          userId: r.user_id,
          street: r.street,
          city: r.city,
          state: r.state,
          postalCode: r.postal_code,
          country: r.country,
          isDefault: Boolean(r.is_default),
        })));
      });
    });
  }

  static async addAddress(address: AddressDTO): Promise<AddressDTO> {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO addresses (id, user_id, street, city, state, postal_code, country, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [address.id, address.userId, address.street, address.city, address.state, address.postalCode, address.country, address.isDefault ? 1 : 0],
        (err) => {
          if (err) return reject(err);
          resolve(address);
        }
      );
    });
  }

  static async deleteAddress(id: string, userId: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      db.run(`DELETE FROM addresses WHERE id = ? AND user_id = ?`, [id, userId], function(err) {
        if (err) return reject(err);
        resolve(this.changes > 0);
      });
    });
  }
}
