from flask import Blueprint, flash, redirect, render_template, request, url_for

from main.extensions import limiter

contact_bp = Blueprint('contact', __name__)

SUBJECT_MAX_LENGTH = 200
MESSAGE_MAX_LENGTH = 5000


@contact_bp.route('/contact', methods=['GET', 'POST'])
@limiter.limit('5 per hour', methods=['POST'])
def contact():
    if request.method == 'POST':
        subject = (request.form.get('subject') or '').strip()
        message = (request.form.get('message') or '').strip()

        if not subject:
            flash('Please enter a subject.', 'error')
            return render_template('contact.html'), 400
        if len(subject) > SUBJECT_MAX_LENGTH:
            flash(f'Subject must be {SUBJECT_MAX_LENGTH} characters or fewer.', 'error')
            return render_template('contact.html'), 400
        if not message:
            flash('Please enter a message.', 'error')
            return render_template('contact.html'), 400
        if len(message) > MESSAGE_MAX_LENGTH:
            flash(f'Message must be {MESSAGE_MAX_LENGTH} characters or fewer.', 'error')
            return render_template('contact.html'), 400

        # Message handling (e.g. email via Resend) goes here once configured.
        flash('Thank you! Your message has been received.', 'success')
        return redirect(url_for('contact.contact'))

    return render_template('contact.html')
