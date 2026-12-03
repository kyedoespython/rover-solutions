from flask_login import UserMixin


class Accounts(UserMixin):
    # A user account backed by the Supabase "accounts" table.
    #
    # This is a plain object (no ORM) mapped from a PostgREST row via from_row.

    def __init__(self, user_id, email, username, password, user_ip=None):
        self.user_id = user_id
        self.email = email
        self.username = username
        self.password = password
        self.user_ip = user_ip

    # Flask-Login reads the id through UserMixin.get_id().
    @property
    def id(self):
        return self.user_id

    @classmethod
    def from_row(cls, row: dict) -> "Accounts":
        return cls(
            user_id=row["user_id"],
            email=row["email"],
            username=row["username"],
            password=row["password"],
            user_ip=row.get("user_ip"),
        )
