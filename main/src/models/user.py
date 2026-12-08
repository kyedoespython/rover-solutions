from flask_login import UserMixin


class Accounts(UserMixin):
    # A user account backed by the Supabase "accounts" table.
    #
    # This is a plain object (no ORM) mapped from a PostgREST row via from_row.

    def __init__(self, user_id, email, username, password):
        self.user_id = user_id
        self.email = email
        self.username = username
        self.password = password

    # Flask-Login reads the id through UserMixin.get_id().
    @property
    def id(self):
        return self.user_id

    @classmethod
    def from_row(cls, row: dict) -> "Accounts":
        return cls(
            user_id=row["user_id"],
            email=row["account_email"],
            username=row["account_username"],
            password=row["account_password"],
        )
