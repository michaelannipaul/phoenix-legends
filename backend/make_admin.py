import sqlite3

try:
    # Connect to your database
    conn = sqlite3.connect('phoenix_legends.db')
    cursor = conn.cursor()

    # Update the first user you created to be an admin
    cursor.execute("UPDATE users SET role = 'admin' WHERE id = 1")
    conn.commit()

    print("Success! Your user account is now an Admin.")
except Exception as e:
    print(f"Error: {e}")
finally:
    conn.close()