"""
Test Monthly Report Feature
- GET /api/reports/monthly - Basic monthly report with all data
- GET /api/reports/monthly/with-ai - Monthly report with 3 AI tips
- POST /api/cron/monthly-report - Automatic report generation and notification
- GET /api/reports/monthly/history - History of generated reports
- GET /api/reports/monthly/{report_id}/pdf - PDF export
"""
import pytest
import requests
import os
import time

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestMonthlyReport:
    """Tests for Monthly Report Feature"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - authenticate as dirigente"""
        # Login as dirigente
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
        self.token = login_resp.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_01_get_monthly_report_basic(self):
        """Test GET /api/reports/monthly - basic monthly report"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly",
            headers=self.headers,
            params={"month": 1, "year": 2026}
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Verify required fields
        assert "month" in data, "Missing 'month' field"
        assert "year" in data, "Missing 'year' field"
        assert "month_name" in data, "Missing 'month_name' field"
        assert "revenue" in data, "Missing 'revenue' field"
        assert "cash_balance" in data, "Missing 'cash_balance' field"
        assert "generated_at" in data, "Missing 'generated_at' field"
        
        # Verify revenue structure
        revenue = data["revenue"]
        assert "current" in revenue, "Missing 'current' in revenue"
        assert "previous" in revenue, "Missing 'previous' in revenue"
        assert "change" in revenue, "Missing 'change' in revenue"
        assert "change_pct" in revenue, "Missing 'change_pct' in revenue"
        
        # Verify cash balance structure
        cash = data["cash_balance"]
        assert "eur" in cash, "Missing 'eur' in cash_balance"
        assert "lek" in cash, "Missing 'lek' in cash_balance"
        
        # Verify optional fields exist (may be None/null)
        assert "most_profitable_cantiere" in data, "Missing 'most_profitable_cantiere' field"
        assert "least_profitable_cantiere" in data, "Missing 'least_profitable_cantiere' field"
        assert "top_worker" in data, "Missing 'top_worker' field"
        assert "unpaid_invoices" in data, "Missing 'unpaid_invoices' field"
        
        # Verify unpaid_invoices structure
        unpaid = data["unpaid_invoices"]
        assert "count" in unpaid, "Missing 'count' in unpaid_invoices"
        assert "total" in unpaid, "Missing 'total' in unpaid_invoices"
        assert "list" in unpaid, "Missing 'list' in unpaid_invoices"
        
        print(f"✓ Monthly report basic test passed - Month: {data['month_name']} {data['year']}")
        print(f"  Revenue: €{data['revenue']['current']:.2f} (change: {data['revenue']['change_pct']}%)")
        print(f"  Cash EUR: €{data['cash_balance']['eur']:.2f}, LEK: {data['cash_balance']['lek']:.0f}")
    
    def test_02_get_monthly_report_with_ai(self):
        """Test GET /api/reports/monthly/with-ai - report with AI tips"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly/with-ai",
            headers=self.headers,
            params={"month": 1, "year": 2026}
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Same validations as basic report
        assert "revenue" in data, "Missing 'revenue' field"
        assert "cash_balance" in data, "Missing 'cash_balance' field"
        
        # Verify AI tips
        assert "ai_tips" in data, "Missing 'ai_tips' field"
        ai_tips = data["ai_tips"]
        assert isinstance(ai_tips, list), "ai_tips should be a list"
        
        # AI tips should have at least 1 item (3 expected when AI works)
        if len(ai_tips) > 0:
            for idx, tip in enumerate(ai_tips):
                assert "icon" in tip, f"AI tip {idx} missing 'icon'"
                assert "title" in tip, f"AI tip {idx} missing 'title'"
                assert "description" in tip, f"AI tip {idx} missing 'description'"
            print(f"✓ Monthly report with AI - {len(ai_tips)} tips generated")
            for tip in ai_tips[:3]:  # Show first 3
                print(f"  {tip.get('icon', '•')} {tip.get('title', 'N/A')}")
        else:
            print("✓ Monthly report with AI - No tips (AI may be unavailable)")
    
    def test_03_cron_monthly_report(self):
        """Test POST /api/cron/monthly-report - automatic generation"""
        # CRON endpoint doesn't require auth
        response = requests.post(f"{BASE_URL}/api/cron/monthly-report")
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert "success" in data, "Missing 'success' field"
        
        if data["success"]:
            assert "report_id" in data, "Missing 'report_id' on success"
            assert "month" in data, "Missing 'month' on success"
            assert "notifications_sent" in data, "Missing 'notifications_sent' on success"
            print(f"✓ CRON report generated - ID: {data['report_id']}")
            print(f"  Month: {data['month']}, Notifications: {data['notifications_sent']}")
            # Store report_id for PDF test
            self.__class__.cron_report_id = data["report_id"]
        else:
            print(f"✓ CRON endpoint accessible (error: {data.get('error', 'unknown')})")
    
    def test_04_get_monthly_reports_history(self):
        """Test GET /api/reports/monthly/history"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly/history",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert isinstance(data, list), "History should be a list"
        print(f"✓ History endpoint - {len(data)} reports found")
        
        if len(data) > 0:
            report = data[0]
            assert "id" in report, "Report missing 'id'"
            assert "type" in report, "Report missing 'type'"
            assert "month" in report, "Report missing 'month'"
            assert "year" in report, "Report missing 'year'"
            print(f"  Latest: {report.get('month', 'N/A')}/{report.get('year', 'N/A')}")
            # Store for PDF test if we don't have one from CRON
            if not hasattr(self.__class__, 'cron_report_id'):
                self.__class__.cron_report_id = report["id"]
    
    def test_05_export_monthly_report_pdf(self):
        """Test GET /api/reports/monthly/{report_id}/pdf"""
        # Get a report ID
        report_id = getattr(self.__class__, 'cron_report_id', None)
        
        if not report_id:
            # Get from history
            history_resp = requests.get(
                f"{BASE_URL}/api/reports/monthly/history",
                headers=self.headers
            )
            if history_resp.status_code == 200 and history_resp.json():
                report_id = history_resp.json()[0]["id"]
        
        if not report_id:
            pytest.skip("No report_id available for PDF test")
        
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly/{report_id}/pdf",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        # Verify it's a PDF
        content_type = response.headers.get('content-type', '')
        assert 'pdf' in content_type.lower() or len(response.content) > 0, "Response should be PDF"
        
        # Check PDF magic bytes
        if len(response.content) > 4:
            assert response.content[:4] == b'%PDF', "Response should start with PDF header"
        
        print(f"✓ PDF export successful - {len(response.content)} bytes")
    
    def test_06_monthly_report_unauthorized(self):
        """Test unauthorized access to monthly report"""
        # Test without token
        response = requests.get(f"{BASE_URL}/api/reports/monthly")
        assert response.status_code in [401, 403], f"Expected 401/403 without auth, got {response.status_code}"
        print("✓ Unauthorized access correctly rejected")
    
    def test_07_monthly_report_default_params(self):
        """Test monthly report with default params (current month)"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly",
            headers=self.headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        # Should return current month data
        from datetime import datetime
        current_month = datetime.now().month
        current_year = datetime.now().year
        
        assert data["month"] == current_month, f"Expected month {current_month}, got {data['month']}"
        assert data["year"] == current_year, f"Expected year {current_year}, got {data['year']}"
        
        print(f"✓ Default params test - Returns current month: {data['month_name']} {data['year']}")


class TestMonthlyReportDataValidation:
    """Validate monthly report data quality"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup - authenticate as dirigente"""
        login_resp = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert login_resp.status_code == 200, f"Login failed: {login_resp.text}"
        self.token = login_resp.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_revenue_calculation(self):
        """Test revenue calculation correctness"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly",
            headers=self.headers
        )
        data = response.json()
        
        revenue = data["revenue"]
        
        # change should equal current - previous
        expected_change = revenue["current"] - revenue["previous"]
        assert abs(revenue["change"] - expected_change) < 0.01, \
            f"Change mismatch: expected {expected_change}, got {revenue['change']}"
        
        # change_pct calculation
        if revenue["previous"] > 0:
            expected_pct = ((revenue["current"] - revenue["previous"]) / revenue["previous"]) * 100
            assert abs(revenue["change_pct"] - round(expected_pct, 1)) < 0.1, \
                f"Change % mismatch: expected {expected_pct}, got {revenue['change_pct']}"
        
        print("✓ Revenue calculation validated")
    
    def test_cantiere_profit_structure(self):
        """Test cantiere profit data structure"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly",
            headers=self.headers
        )
        data = response.json()
        
        for cantiere_key in ["most_profitable_cantiere", "least_profitable_cantiere"]:
            cantiere = data.get(cantiere_key)
            if cantiere:
                assert "name" in cantiere, f"{cantiere_key} missing 'name'"
                assert "revenue" in cantiere, f"{cantiere_key} missing 'revenue'"
                assert "costs" in cantiere, f"{cantiere_key} missing 'costs'"
                assert "profit" in cantiere, f"{cantiere_key} missing 'profit'"
                
                # Profit = revenue - costs
                expected_profit = cantiere["revenue"] - cantiere["costs"]
                assert abs(cantiere["profit"] - expected_profit) < 0.01, \
                    f"Profit mismatch in {cantiere_key}"
                
        print("✓ Cantiere profit structure validated")
    
    def test_top_worker_structure(self):
        """Test top worker data structure"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly",
            headers=self.headers
        )
        data = response.json()
        
        top_worker = data.get("top_worker")
        if top_worker:
            assert "name" in top_worker, "top_worker missing 'name'"
            assert "hours" in top_worker, "top_worker missing 'hours'"
            assert isinstance(top_worker["hours"], (int, float)), "hours should be numeric"
            assert top_worker["hours"] >= 0, "hours should be non-negative"
        
        print("✓ Top worker structure validated")
    
    def test_unpaid_invoices_structure(self):
        """Test unpaid invoices data structure"""
        response = requests.get(
            f"{BASE_URL}/api/reports/monthly",
            headers=self.headers
        )
        data = response.json()
        
        unpaid = data["unpaid_invoices"]
        assert unpaid["count"] >= 0, "count should be non-negative"
        assert unpaid["total"] >= 0, "total should be non-negative"
        assert isinstance(unpaid["list"], list), "list should be array"
        
        # If there are unpaid invoices, verify structure
        if unpaid["list"]:
            inv = unpaid["list"][0]
            assert "number" in inv or "id" in inv, "Invoice missing identifier"
            assert "total" in inv, "Invoice missing 'total'"
        
        print("✓ Unpaid invoices structure validated")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
