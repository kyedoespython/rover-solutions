from flask import Blueprint, render_template
from flask_login import login_required

quotes_bp = Blueprint('quotes', __name__)


@quotes_bp.route('/quotes', methods=['GET'])
@login_required
def quotes_route():
    return render_template('quotes.html')
