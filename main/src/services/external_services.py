# External service integrations.
#
# This module is the home for backend code that talks to external services,
# such as payment providers. No provider has been chosen yet, so the functions
# below are placeholders to be implemented later.


def create_payment_session(plan: str, customer_email: str) -> str:
    # Create a checkout session with the payment provider.
    #
    # plan: The selected plan key (e.g. "free" or "pro").
    # customer_email: The email address of the paying customer.
    # Returns a checkout/redirect URL once a provider is configured.
    # Raises NotImplementedError until a payment provider is wired up.
    raise NotImplementedError("Payment provider is not configured yet.")
