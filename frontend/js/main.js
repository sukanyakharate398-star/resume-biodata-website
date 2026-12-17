/**
 * Main frontend interactions using jQuery for navigation, smooth scrolling,
 * project filtering, collapsible details, and back-to-top UI behavior.
 */

(function () {
  // Set current copyright year immediately even if jQuery CDN is unavailable
  document.addEventListener('DOMContentLoaded', function () {
    var yearEl = document.getElementById('current-year');
    if (yearEl) {
      yearEl.textContent = new Date().getFullYear();
    }
  });

  if (typeof window.jQuery === 'undefined') {
    console.warn('jQuery is not loaded. Interactive jQuery enhancements are skipped.');
    return;
  }

  $(document).ready(function () {
    // 1. Highlight active navigation link based on current URL filename
    var currentPage = window.location.pathname.split('/').pop() || 'index.html';
    $('.nav-link').each(function () {
      var linkHref = $(this).attr('href');
      if (linkHref === currentPage) {
        $('.nav-link').removeClass('active');
        $(this).addClass('active');
      }
    });

    // 2. Mobile navigation menu toggle using jQuery slideToggle
    $('.nav-toggle').on('click', function () {
      var $nav = $('.main-nav');
      var isExpanded = $(this).attr('aria-expanded') === 'true';

      $(this).attr('aria-expanded', String(!isExpanded));
      $nav.stop(true, true).slideToggle(220, function () {
        $nav.toggleClass('open', $nav.is(':visible'));
      });
    });

    // Reset inline menu styles when resizing back to desktop width
    $(window).on('resize', function () {
      if ($(window).width() > 768) {
        $('.main-nav').removeAttr('style').removeClass('open');
        $('.nav-toggle').attr('aria-expanded', 'false');
      }
    });

    // 3. Smooth scrolling for intra-page anchor links (e.g., Explore More button)
    $('a.smooth-scroll[href^="#"]').on('click', function (event) {
      var targetSelector = $(this).attr('href');
      var $target = $(targetSelector);

      if ($target.length) {
        event.preventDefault();
        $('html, body').animate(
          {
            scrollTop: $target.offset().top - 78
          },
          500
        );
      }
    });

    // 4. Back-to-top button visibility and smooth scroll
    var $backToTop = $('#back-to-top');
    $(window).on('scroll', function () {
      if ($(this).scrollTop() > 260) {
        $backToTop.fadeIn(200).css('display', 'flex');
      } else {
        $backToTop.fadeOut(200);
      }
    });

    $backToTop.on('click', function () {
      $('html, body').animate({ scrollTop: 0 }, 450);
    });

    // 5. Interactive project category filter on skills.html (delegated for dynamic cards)
    $(document).on('click', '.filter-btn', function () {
      var category = String($(this).data('filter') || 'all');
      $('.filter-btn').removeClass('active');
      $(this).addClass('active');

      if (category === 'all') {
        $('.project-card').fadeIn(220);
      } else {
        $('.project-card').each(function () {
          if (String($(this).data('category')) === category) {
            $(this).fadeIn(220);
          } else {
            $(this).hide();
          }
        });
      }
    });

    // 6. Expand/collapse certification details on experience.html (delegated for dynamic cards)
    $(document).on('click', '.toggle-details-btn', function () {
      var $panel = $(this).siblings('.details-panel');
      var $btn = $(this);

      $panel.stop(true, true).slideToggle(220, function () {
        $btn.text($panel.is(':visible') ? 'Hide Details' : 'Toggle Details');
      });
    });
  });
})();
